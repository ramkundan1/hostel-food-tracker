"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import nepaliDateConverter from "nepali-date-converter";
import { Pencil, Trash2, X } from "lucide-react";
import Brand from "@/components/Brand";
import PageNav from "@/components/PageNav";
import {
  NEPALI_MONTHS,
  nepaliDateError,
  nepaliToAdString,
  adStringToNepali,
  formatNepaliDate,
  todayNepali,
  type NepaliDateValue,
} from "@/components/NepaliDatePicker";
import { formatMoney, currencySymbol, DEFAULT_CURRENCY } from "@/lib/currency";

type Item = {
  id: number;
  description: string;
  amount: number;
  nepaliDate: number;
  date: string;
};

type MonthData = {
  items: Item[];
  additionalTotal: number;
  foodTotal: number;
  currency: string;
  calendarPreference: string;
};

const PREFERENCE_KEY = "e-tracker:include-food";

function englishDateLabel(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function todayEnglishString(): string {
  return new Date().toISOString().slice(0, 10);
}

function englishMonthName(year: number, monthIndex: number): string {
  const firstDay = new nepaliDateConverter(year, monthIndex, 1).toJsDate();
  return firstDay.toLocaleDateString("en-US", { month: "long" });
}

// The English year a given Nepali (year, month) actually falls in. Tied to
// the month, not just the year, because a Nepali year starts in April — the
// same Nepali year's earlier and later months can fall in different English
// years, so this keeps the month and year dropdowns always consistent with
// each other instead of pairing an English month with an unrelated Nepali
// year number.
function englishYear(year: number, monthIndex: number): number {
  const firstDay = new nepaliDateConverter(year, monthIndex, 1).toJsDate();
  return firstDay.getFullYear();
}

export default function ExpensesPage() {
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<MonthData | null>(null);
  const [includeFood, setIncludeFood] = useState(false);

  // One selected date drives everything: which month's list is shown, and
  // which day a new (or edited) purchase is logged under. There's no
  // separate "date bought" field anymore — picking a day up here is enough.
  const [nepaliDate, setNepaliDate] = useState<NepaliDateValue>(() => todayNepali());
  const [englishDate, setEnglishDate] = useState(() => todayEnglishString());

  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  // Set while editing an existing item; the same form is reused for both.
  const [editingId, setEditingId] = useState<number | null>(null);
  const descriptionRef = useRef<HTMLInputElement>(null);

  const current = todayNepali();
  const useEnglish = data?.calendarPreference === "english";

  async function load(year: number, month: number) {
    const res = await fetch(`/api/expenses?year=${year}&month=${month}`);

    if (res.status === 401) {
      router.push("/login");
      return;
    }

    setData(await res.json());
    setLoading(false);
  }

  useEffect(() => {
    // Remember which of the two totals the person last looked at.
    try {
      setIncludeFood(localStorage.getItem(PREFERENCE_KEY) === "1");
    } catch {
      // storage can be blocked; the default is fine
    }

    load(nepaliDate.year, nepaliDate.month);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function chooseMode(next: boolean) {
    setIncludeFood(next);

    try {
      localStorage.setItem(PREFERENCE_KEY, next ? "1" : "0");
    } catch {
      // ignore
    }
  }

  // Changing the month or year moves which list is shown, so it reloads.
  // The day resets to 1 so a day that doesn't exist in the new month (like
  // the 30th moving to a 29-day month) can never linger as a stale value.
  function chooseMonth(monthIndex: number) {
    const safeMonth =
      nepaliDate.year === current.year && monthIndex > current.month
        ? current.month
        : monthIndex;

    const next = { ...nepaliDate, month: safeMonth, day: 1 };
    setNepaliDate(next);
    load(next.year, next.month);
  }

  function chooseYear(year: number) {
    const safeMonth =
      year === current.year && nepaliDate.month > current.month
        ? current.month
        : nepaliDate.month;

    const next = { ...nepaliDate, year, month: safeMonth, day: 1 };
    setNepaliDate(next);
    load(next.year, next.month);
  }

  // Changing just the day doesn't move the list — it only changes which day
  // a purchase would be logged under within the month already being viewed.
  function chooseDay(day: number) {
    setNepaliDate((prev) => ({ ...prev, day }));
  }

  function chooseEnglishDate(value: string) {
    if (!value) return;

    setEnglishDate(value);

    const bs = adStringToNepali(value);
    setNepaliDate(bs);
    load(bs.year, bs.month);
  }

  function resetToToday() {
    const today = todayNepali();
    setNepaliDate(today);
    setEnglishDate(todayEnglishString());
    load(today.year, today.month);
  }

  function startEdit(item: Item) {
    setEditingId(item.id);
    setDescription(item.description);
    setAmount(String(item.amount));
    setEnglishDate(item.date.slice(0, 10));
    setNepaliDate(adStringToNepali(item.date.slice(0, 10)));
    setError("");
    descriptionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    descriptionRef.current?.focus();
  }

  function cancelEdit() {
    setEditingId(null);
    setDescription("");
    setAmount("");
    setError("");
    // Deliberately leaves the selected date as-is — cancelling an edit
    // shouldn't also navigate the page away from whatever month is open.
  }

  async function addItem(event: FormEvent) {
    event.preventDefault();
    setError("");

    if (description.trim().length < 2) {
      setError("Describe what you bought.");
      return;
    }

    const price = Number(amount);

    if (!Number.isFinite(price) || price <= 0) {
      setError("Enter a valid price.");
      return;
    }

    if (!useEnglish) {
      const dateProblem = nepaliDateError(nepaliDate);

      if (dateProblem) {
        setError(dateProblem);
        return;
      }
    } else if (!englishDate) {
      setError("Pick a date.");
      return;
    }

    const dateToSend = useEnglish ? englishDate : nepaliToAdString(nepaliDate);

    setAdding(true);

    const res = await fetch("/api/expenses", {
      method: editingId ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        editingId
          ? { id: editingId, description, amount: price, date: dateToSend }
          : { description, amount: price, date: dateToSend }
      ),
    });

    const json = await res.json();
    setAdding(false);

    if (!res.ok) {
      setError(json.error ?? "Couldn't save that. Try again.");
      return;
    }

    const wasEditing = editingId !== null;

    setDescription("");
    setAmount("");
    setEditingId(null);

    const target = useEnglish ? adStringToNepali(dateToSend) : nepaliDate;
    await load(target.year, target.month);

    // Keep the flow going for someone logging several receipts in a row.
    if (!wasEditing) {
      descriptionRef.current?.focus();
    }
  }

  async function removeItem(item: Item) {
    const confirmed = window.confirm(
      `Remove "${item.description}" (${formatMoney(item.amount, data?.currency ?? DEFAULT_CURRENCY)})?`
    );

    if (!confirmed) return;

    setDeletingId(item.id);

    const res = await fetch(`/api/expenses?id=${item.id}`, { method: "DELETE" });

    setDeletingId(null);

    if (!res.ok) {
      setError("Couldn't remove that item. Try again.");
      return;
    }

    if (editingId === item.id) cancelEdit();

    await load(nepaliDate.year, nepaliDate.month);
  }

  if (loading || !data) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-slate-50 text-slate-900">
        <p className="text-slate-400">Loading...</p>
      </main>
    );
  }

  const currency = data.currency || DEFAULT_CURRENCY;
  const isNpr = currency === "NPR";
  const total = data.additionalTotal + (includeFood ? data.foodTotal : 0);
  const monthLabel = useEnglish
    ? englishMonthName(nepaliDate.year, nepaliDate.month)
    : NEPALI_MONTHS[nepaliDate.month];

  return (
    <main className="min-h-dvh bg-slate-50 p-4 text-slate-900 sm:p-6">
      <div className="mx-auto max-w-2xl">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <Brand />
            <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight">
              Expenses
            </h1>
          </div>
          <PageNav />
        </div>

        <div className="mt-6 flex items-center justify-between">
          <p className="text-sm font-medium text-slate-700">
            {editingId ? "Editing — dated" : "Viewing, and logging new purchases for"}
          </p>
          <button
            type="button"
            onClick={resetToToday}
            className="text-sm font-medium text-blue-600 hover:text-blue-700"
          >
            Today
          </button>
        </div>

        {useEnglish ? (
          <div className="mt-2">
            <input
              type="date"
              aria-label="Date"
              value={englishDate}
              max={todayEnglishString()}
              onChange={(e) => chooseEnglishDate(e.target.value)}
              className="w-full min-w-0 rounded-xl border border-slate-300 bg-white p-3 text-base font-medium text-slate-900 outline-none focus:border-blue-500 focus:ring-[3px] focus:ring-blue-600/15"
            />
            <p className="mt-2 text-sm text-slate-500">
              ≈ {formatNepaliDate(nepaliDate)} (BS)
            </p>
          </div>
        ) : (
          <div className="mt-2 grid grid-cols-3 gap-2">
            <select
              aria-label="Month"
              value={nepaliDate.month}
              onChange={(e) => chooseMonth(Number(e.target.value))}
              className="w-full min-w-0 rounded-xl border border-slate-300 bg-white p-3 text-base font-medium text-slate-900 outline-none focus:border-blue-500 focus:ring-[3px] focus:ring-blue-600/15"
            >
              {NEPALI_MONTHS.map((name, index) => (
                <option
                  key={name}
                  value={index}
                  disabled={nepaliDate.year === current.year && index > current.month}
                >
                  {name}
                </option>
              ))}
            </select>

            <select
              aria-label="Year"
              value={nepaliDate.year}
              onChange={(e) => chooseYear(Number(e.target.value))}
              className="w-full min-w-0 rounded-xl border border-slate-300 bg-white p-3 text-base font-medium text-slate-900 outline-none focus:border-blue-500 focus:ring-[3px] focus:ring-blue-600/15"
            >
              {Array.from({ length: 11 }, (_, i) => current.year - i).map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>

            <select
              aria-label="Day"
              value={nepaliDate.day}
              onChange={(e) => chooseDay(Number(e.target.value))}
              className="w-full min-w-0 rounded-xl border border-slate-300 bg-white p-3 text-base font-medium text-slate-900 outline-none focus:border-blue-500 focus:ring-[3px] focus:ring-blue-600/15"
            >
              {Array.from({ length: 32 }, (_, i) => i + 1).map((day) => (
                <option
                  key={day}
                  value={day}
                  disabled={
                    nepaliDate.year === current.year &&
                    nepaliDate.month === current.month &&
                    day > current.day
                  }
                >
                  {day}
                </option>
              ))}
            </select>
          </div>
        )}

        <section className="mt-4 rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
          <div
            role="group"
            aria-label="What to include in the total"
            className="grid grid-cols-2 gap-1 rounded-xl bg-slate-50 p-1"
          >
            <button
              onClick={() => chooseMode(false)}
              aria-pressed={!includeFood}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                !includeFood
                  ? "bg-blue-600 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              Additional only
            </button>
            <button
              onClick={() => chooseMode(true)}
              aria-pressed={includeFood}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                includeFood
                  ? "bg-blue-600 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              Additional + food
            </button>
          </div>

          {!isNpr && includeFood && (
            <p className="mt-2 rounded-xl bg-white p-3 text-xs text-slate-500">
              Your purchases are in {currencySymbol(currency)} and food is
              tracked in NPR for everyone — the total below adds the two
              numbers together as-is, with no currency conversion.
            </p>
          )}

          <p className="mt-5 text-sm text-slate-500">Total for {monthLabel}</p>
          <p className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">
            {formatMoney(total, currency)}
          </p>

          <dl className="mt-5 space-y-2 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">
                Additional purchases ({data.items.length})
              </dt>
              <dd className="font-medium">{formatMoney(data.additionalTotal, currency)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-500">
                Food — lunch &amp; dinner
                {!includeFood && (
                  <span className="ml-2 text-xs text-slate-400">
                    (not included)
                  </span>
                )}
              </dt>
              <dd className={includeFood ? "font-medium" : "text-slate-400"}>
                {formatMoney(data.foodTotal, "NPR")}
              </dd>
            </div>
          </dl>
        </section>

        <section className="mt-6 rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">
                {editingId ? "Edit purchase" : "Add a purchase"}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {editingId
                  ? "Update the details below and save."
                  : `Logged for the date selected above${useEnglish ? "" : ` — ${formatNepaliDate(nepaliDate)}`}.`}
              </p>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={cancelEdit}
                aria-label="Cancel editing"
                className="shrink-0 rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>

          <form onSubmit={addItem} className="mt-4 space-y-4">
            <div>
              <label
                htmlFor="description"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                What did you buy?
              </label>
              <input
                ref={descriptionRef}
                id="description"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Jeans, notebook, phone cover"
                maxLength={100}
                className="w-full rounded-xl border border-slate-300 bg-white p-3 text-slate-900 outline-none focus:border-blue-500 focus:ring-[3px] focus:ring-blue-600/15"
              />
            </div>

            <div>
              <label
                htmlFor="amount"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Price ({currencySymbol(currency)})
              </label>
              <input
                id="amount"
                type="number"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                min="0.01"
                step="0.01"
                className="w-full rounded-xl border border-slate-300 bg-white p-3 text-slate-900 outline-none focus:border-blue-500 focus:ring-[3px] focus:ring-blue-600/15"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={adding}
              className="w-full rounded-full bg-blue-600 px-5 py-3 font-semibold text-white transition-all hover:bg-blue-700 active:scale-[0.98] disabled:opacity-50 sm:w-auto"
            >
              {adding
                ? (editingId ? "Saving..." : "Adding...")
                : (editingId ? "Save changes" : "Add purchase")}
            </button>
          </form>
        </section>

        <section className="mt-6">
          <h2 className="font-display text-xl font-semibold tracking-tight">
            {monthLabel} purchases
          </h2>

          <div className="mt-3 space-y-2">
            {data.items.length === 0 && (
              <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                No additional purchases this month.
              </p>
            )}

            {data.items.map((item) => (
              <div
                key={item.id}
                className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${
                  editingId === item.id
                    ? "border-blue-300 bg-blue-50"
                    : "border-slate-200"
                }`}
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{item.description}</p>
                  <p className="text-xs text-slate-400">
                    {useEnglish
                      ? englishDateLabel(item.date)
                      : `${NEPALI_MONTHS[nepaliDate.month]} ${item.nepaliDate}`}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <p className="mr-1 font-semibold">{formatMoney(item.amount, currency)}</p>
                  <button
                    onClick={() => startEdit(item)}
                    aria-label={`Edit ${item.description}`}
                    className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-blue-600"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => removeItem(item)}
                    disabled={deletingId === item.id}
                    aria-label={`Remove ${item.description}`}
                    className="rounded-full p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
