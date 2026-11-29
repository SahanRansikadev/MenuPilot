"use client";

import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Download, Eye, Pencil, Plus, Printer, Save, Trash2, X } from "lucide-react";
import { API_BASE_URL } from "../../../lib/api";

type UserOption = { id: string; name: string; email: string; role: "admin" | "kitchenTeam" | "guest" };
type HotelOption = { id: string; name: string; location: string };
type BookingOption = {
  id: string;
  guest: { id: string; name: string; email: string };
  date: string;
  status: string;
  hotel: { id: string; name: string; location: string };
  guestCount: number;
  meals: Array<{ type: string; name?: string; time: string }>;
};
type IngredientDraft = { name: string; quantity: string; unit: string; unitPrice: string };
type MealDraft = {
  key: string;
  costingId?: string;
  bookingId: string;
  mealIndex: number;
  allocatedAmount: string;
  ingredients: IngredientDraft[];
};
type KitchenCosting = {
  id: string;
  hotel: { id: string; name: string };
  user: { id: string; name: string; email: string };
  booking: { id: string; date: string; guestCount: number };
  meal: { index: number; type: string; name: string; time: string };
  allocatedAmount: number;
  ingredients: Array<{ id: string; name: string; quantity: number; unit: string; unitPrice: number; total: number }>;
  totalCost: number;
  balance: number;
  createdAt: string;
};

type Props = {
  hotels: HotelOption[];
  users: UserOption[];
  bookings: BookingOption[];
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const result = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(result.error || "The request could not be completed.");
  return result;
}

function formatDate(value: string) {
  if (!value) return "—";
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" })
    .format(new Date(year, month - 1, day));
}

function formatMoney(value: number) {
  return `LKR ${value.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function totalForMeal(meal: MealDraft) {
  return meal.ingredients.reduce((total, item) => {
    const quantity = Number(item.quantity);
    const unitPrice = Number(item.unitPrice);
    return total + (
      Number.isFinite(quantity) &&
      Number.isFinite(unitPrice) &&
      quantity > 0 &&
      unitPrice >= 0
        ? quantity * unitPrice
        : 0
    );
  }, 0);
}

function csvCell(value: string | number) {
  const text = String(value);
  const safe = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

export default function KitchenCostingManagement({ hotels, users, bookings }: Props) {
  const [costings, setCostings] = useState<KitchenCosting[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [hotelId, setHotelId] = useState("");
  const [userId, setUserId] = useState("");
  const [mealChoice, setMealChoice] = useState("");
  const [meals, setMeals] = useState<MealDraft[]>([]);
  const [dateFilter, setDateFilter] = useState("");
  const [search, setSearch] = useState("");
  const [exportUserId, setExportUserId] = useState("");
  const [viewing, setViewing] = useState<KitchenCosting | null>(null);

  async function loadCostings() {
    setError("");
    try {
      const result = await request<{ costings: KitchenCosting[] }>("/admin/costings");
      setCostings(result.costings);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load kitchen costings.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadCostings();
  }, []);

  const hotelGuestIds = useMemo(() => new Set(
    bookings
      .filter((booking) => booking.hotel.id === hotelId)
      .map((booking) => booking.guest.id),
  ), [bookings, hotelId]);
  const guestOptions = users
    .filter((user) => user.role === "guest" && hotelGuestIds.has(user.id))
    .sort((left, right) => left.name.localeCompare(right.name));

  const bookingMeals = useMemo(() => bookings
    .filter((booking) =>
      booking.hotel.id === hotelId &&
      booking.guest.id === userId &&
      booking.status !== "cancelled",
    )
    .flatMap((booking) => booking.meals.map((meal, mealIndex) => ({
      booking,
      meal,
      mealIndex,
      key: `${booking.id}:${mealIndex}`,
    })))
    .sort((left, right) =>
      left.booking.date.localeCompare(right.booking.date) ||
      left.meal.time.localeCompare(right.meal.time),
    ), [bookings, hotelId, userId]);

  const savedMealKeys = new Set(costings.map((costing) => `${costing.booking.id}:${costing.meal.index}`));
  const addedMealKeys = new Set(meals.map((meal) => `${meal.bookingId}:${meal.mealIndex}`));
  const availableBookingMeals = bookingMeals.filter(({ key }) =>
    !savedMealKeys.has(key) && !addedMealKeys.has(key),
  );

  const filteredCostings = costings.filter((costing) => {
    const matchesDate = !dateFilter || costing.booking.date === dateFilter;
    const query = search.trim().toLocaleLowerCase();
    const matchesSearch = !query || [
      costing.user.name,
      costing.user.email,
      costing.hotel.name,
      costing.meal.type,
      costing.meal.name,
    ].some((value) => value.toLocaleLowerCase().includes(query));
    return matchesDate && matchesSearch;
  });

  const exportCostings = costings.filter((costing) =>
    (!dateFilter || costing.booking.date === dateFilter) &&
    (!exportUserId || costing.user.id === exportUserId),
  );
  const exportUsers = [...new Map(costings.map((costing) => [costing.user.id, costing.user])).values()]
    .sort((left, right) => left.name.localeCompare(right.name));

  function resetForm() {
    setHotelId("");
    setUserId("");
    setMealChoice("");
    setMeals([]);
  }

  function addBookingMeal() {
    const selected = bookingMeals.find((item) => item.key === mealChoice);
    if (!selected || meals.some((meal) => meal.bookingId === selected.booking.id && meal.mealIndex === selected.mealIndex)) return;
    setMeals((current) => [...current, {
      key: crypto.randomUUID(),
      bookingId: selected.booking.id,
      mealIndex: selected.mealIndex,
      allocatedAmount: "",
      ingredients: [{ name: "", quantity: "", unit: "", unitPrice: "" }],
    }]);
    setMealChoice("");
  }

  function updateMeal(mealKey: string, update: (meal: MealDraft) => MealDraft) {
    setMeals((current) => current.map((meal) => meal.key === mealKey ? update(meal) : meal));
  }

  function updateIngredient(mealKey: string, ingredientIndex: number, patch: Partial<IngredientDraft>) {
    updateMeal(mealKey, (meal) => ({
      ...meal,
      ingredients: meal.ingredients.map((item, index) =>
        index === ingredientIndex ? { ...item, ...patch } : item,
      ),
    }));
  }

  async function saveCostings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hotelId || !userId || !meals.length) {
      setError("Choose a hotel, guest, and at least one booking meal.");
      return;
    }
    if (meals.some((meal) => meal.ingredients.length === 0)) {
      setError("Add at least one ingredient to every selected booking meal.");
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");
    let remainingMeals = [...meals];
    let savedCount = 0;
    try {
      for (const meal of meals) {
        const payload = {
          allocatedAmount: Number(meal.allocatedAmount),
          ingredients: meal.ingredients.map((item) => ({
            name: item.name.trim(),
            quantity: Number(item.quantity),
            unit: item.unit.trim(),
            unitPrice: Number(item.unitPrice),
          })),
        };
        if (meal.costingId) {
          await request(`/admin/costings/${encodeURIComponent(meal.costingId)}`, {
            method: "PUT",
            body: JSON.stringify(payload),
          });
        } else {
          await request("/admin/costings", {
            method: "POST",
            body: JSON.stringify({
              hotelId,
              userId,
              bookingId: meal.bookingId,
              mealIndex: meal.mealIndex,
              ...payload,
            }),
          });
        }
        savedCount += 1;
        remainingMeals = remainingMeals.filter((item) => item.key !== meal.key);
      }

      setMeals(remainingMeals);
      setMessage(`${savedCount} meal costing${savedCount === 1 ? "" : "s"} saved.`);
      await loadCostings();
    } catch (saveError) {
      const saveErrorMessage = saveError instanceof Error
        ? saveError.message
        : "Unable to save kitchen costings.";
      setMeals(remainingMeals);
      if (savedCount) await loadCostings();
      setError(savedCount
        ? `${saveErrorMessage} ${savedCount} meal costing${savedCount === 1 ? " was" : "s were"} saved; the remaining entries are still in the form.`
        : saveErrorMessage);
    } finally {
      setBusy(false);
    }
  }

  function editCosting(costing: KitchenCosting) {
    setHotelId(costing.hotel.id);
    setUserId(costing.user.id);
    setMeals([{
      key: crypto.randomUUID(),
      costingId: costing.id,
      bookingId: costing.booking.id,
      mealIndex: costing.meal.index,
      allocatedAmount: String(costing.allocatedAmount),
      ingredients: costing.ingredients.map((item) => ({
        name: item.name,
        quantity: String(item.quantity),
        unit: item.unit,
        unitPrice: String(item.unitPrice),
      })),
    }]);
    setMealChoice("");
    setError("");
    setMessage("");
    document.getElementById("kitchen-costing-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function deleteCosting(costing: KitchenCosting) {
    if (!window.confirm(`Delete the costing for ${costing.user.name} · ${costing.meal.type}?`)) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await request(`/admin/costings/${encodeURIComponent(costing.id)}`, { method: "DELETE" });
      setMessage("Kitchen costing deleted.");
      if (meals.some((meal) => meal.costingId === costing.id)) setMeals([]);
      await loadCostings();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Unable to delete this costing.");
    } finally {
      setBusy(false);
    }
  }

  function downloadExcel() {
    if (!exportCostings.length) return;
    const rows: Array<Array<string | number>> = [
      ["Booking date", "Hotel", "Guest", "Email", "Meal type", "Meal name", "Meal time", "Allocated", "Ingredients", "Total cost", "Balance", "Result"],
      ...exportCostings.map((costing) => [
        costing.booking.date,
        costing.hotel.name,
        costing.user.name,
        costing.user.email,
        costing.meal.type,
        costing.meal.name,
        costing.meal.time,
        costing.allocatedAmount.toFixed(2),
        costing.ingredients.map((item) => `${item.name}: ${item.quantity} ${item.unit} × ${item.unitPrice}`).join("; "),
        costing.totalCost.toFixed(2),
        Math.abs(costing.balance).toFixed(2),
        costing.balance >= 0 ? "Surplus" : "Loss",
      ]),
    ];
    const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
    const file = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = `MenuPilot-costings-${dateFilter || "all-dates"}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function downloadPdf() {
    if (!exportCostings.length) return;
    window.print();
  }

  return (
    <div className="admin-costing-management">
      {error && <p className="dashboard-auth-error" role="alert">{error}</p>}
      {message && <p className="admin-success-message" role="status">{message}</p>}

      <form id="kitchen-costing-form" className="admin-card admin-costing-form" onSubmit={(event) => void saveCostings(event)}>
        <div className="admin-card-heading">
          <div><h2>Kitchen costing form</h2><p>Select the hotel and guest first, then add one or more booked meals.</p></div>
          <Save size={18} />
        </div>
        <div className="admin-costing-filters">
          <label>Hotel
            <select required value={hotelId} onChange={(event) => { setHotelId(event.target.value); setUserId(""); setMeals([]); setMealChoice(""); }}>
              <option value="">Select a hotel</option>
              {hotels.map((hotel) => <option value={hotel.id} key={hotel.id}>{hotel.name} · {hotel.location}</option>)}
            </select>
          </label>
          <label>Guest
            <select required value={userId} disabled={!hotelId} onChange={(event) => { setUserId(event.target.value); setMeals([]); setMealChoice(""); }}>
              <option value="">Select a guest</option>
              {guestOptions.map((user) => <option value={user.id} key={user.id}>{user.name} · {user.email}</option>)}
            </select>
          </label>
          <label>Booking meal
            <select value={mealChoice} disabled={!userId || !availableBookingMeals.length} onChange={(event) => setMealChoice(event.target.value)}>
              <option value="">{availableBookingMeals.length ? "Select a booked meal" : "No available booked meals"}</option>
              {availableBookingMeals.map(({ booking, meal, mealIndex, key }) => (
                <option value={key} key={key}>
                  {meal.name || meal.type} · {formatDate(booking.date)} · {meal.time}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button type="button" className="admin-secondary-button" onClick={addBookingMeal} disabled={!mealChoice}>
          <Plus size={14} /> Add meal
        </button>

        {meals.map((meal, mealNumber) => {
          const booking = bookings.find((item) => item.id === meal.bookingId);
          const bookingMeal = booking?.meals[meal.mealIndex];
          const totalCost = totalForMeal(meal);
          const balance = Number(meal.allocatedAmount || 0) - totalCost;
          return (
            <section className="admin-costing-meal-form" key={meal.key}>
              <div className="admin-costing-entry-heading">
                <b>{bookingMeal?.name || bookingMeal?.type || "Booking meal"} · {formatDate(booking?.date || "")} · {bookingMeal?.time || ""}</b>
                <button type="button" className="admin-icon-button danger" aria-label="Remove meal" onClick={() => setMeals((current) => current.filter((item) => item.key !== meal.key))}>
                  <Trash2 size={14} />
                </button>
              </div>
              <label className="admin-costing-allocation">Allocated amount (LKR)
                <input type="number" min="0" max="100000000" step="0.01" required value={meal.allocatedAmount} onChange={(event) => updateMeal(meal.key, (current) => ({ ...current, allocatedAmount: event.target.value }))} />
              </label>
              <div className="admin-costing-ingredient-list">
                <div className="admin-costing-ingredient-heading"><b>Ingredients</b><span>Quantity × unit price = line total</span></div>
                {meal.ingredients.map((ingredient, ingredientIndex) => (
                  <div className="admin-costing-ingredient-line" key={`${meal.key}-${ingredientIndex}`}>
                    <input aria-label={`Meal ${mealNumber + 1} ingredient ${ingredientIndex + 1} name`} placeholder="Ingredient" maxLength={100} required value={ingredient.name} onChange={(event) => updateIngredient(meal.key, ingredientIndex, { name: event.target.value })} />
                    <input aria-label="Quantity" type="number" min="0.001" max="1000000" step="any" placeholder="Quantity" required value={ingredient.quantity} onChange={(event) => updateIngredient(meal.key, ingredientIndex, { quantity: event.target.value })} />
                    <input aria-label="Unit" placeholder="Unit" maxLength={20} value={ingredient.unit} onChange={(event) => updateIngredient(meal.key, ingredientIndex, { unit: event.target.value })} />
                    <input aria-label="Unit price" type="number" min="0" max="100000000" step="0.01" placeholder="Unit price" required value={ingredient.unitPrice} onChange={(event) => updateIngredient(meal.key, ingredientIndex, { unitPrice: event.target.value })} />
                    <span className="admin-costing-line-total">{formatMoney(
                      Number(ingredient.quantity) > 0 && Number(ingredient.unitPrice) >= 0
                        ? Number(ingredient.quantity) * Number(ingredient.unitPrice)
                        : 0,
                    )}</span>
                    <button type="button" className="admin-icon-button danger" aria-label="Remove ingredient" onClick={() => updateMeal(meal.key, (current) => ({ ...current, ingredients: current.ingredients.filter((_, index) => index !== ingredientIndex) }))}>
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
                <button type="button" className="admin-text-button" onClick={() => updateMeal(meal.key, (current) => ({ ...current, ingredients: [...current.ingredients, { name: "", quantity: "", unit: "", unitPrice: "" }] }))}>
                  <Plus size={13} /> Add ingredient
                </button>
              </div>
              <div className="admin-costing-summary">
                <span>Ingredient total <b>{formatMoney(totalCost)}</b></span>
                <span>Allocated <b>{formatMoney(Number(meal.allocatedAmount || 0))}</b></span>
                <strong className={balance >= 0 ? "matched" : "mismatch"}>
                  {balance >= 0 ? "Surplus remaining" : "Over budget / loss"} <b>{formatMoney(Math.abs(balance))}</b>
                </strong>
              </div>
            </section>
          );
        })}
        <div className="admin-costing-form-actions">
          <button type="submit" className="admin-primary-button" disabled={busy || !meals.length}>
            <Save size={15} />{busy ? "Saving..." : meals.some((meal) => meal.costingId) ? "Update costing" : "Save costing"}
          </button>
          {meals.length > 0 && <button type="button" className="admin-secondary-button" disabled={busy} onClick={resetForm}>Clear form</button>}
        </div>
      </form>

      <section className="admin-card admin-costing-records">
        <div className="admin-card-heading">
          <div><h2>Saved costings</h2><p>Filter by booking date or search for a guest.</p></div>
          <span className="booking-total">{filteredCostings.length} records</span>
        </div>
        <div className="admin-costing-filters admin-costing-table-filters">
          <label>Booking date<input type="date" value={dateFilter} onChange={(event) => setDateFilter(event.target.value)} /></label>
          <label className="admin-costing-search">Search guests<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, email, hotel or meal" /></label>
          <label>Export user
            <select value={exportUserId} onChange={(event) => setExportUserId(event.target.value)}>
              <option value="">All users</option>
              {exportUsers.map((user) => <option value={user.id} key={user.id}>{user.name} · {user.email}</option>)}
            </select>
          </label>
        </div>
        <div className="admin-costing-export-actions">
          <button type="button" className="admin-secondary-button" onClick={downloadExcel} disabled={!exportCostings.length}><Download size={14} />Download Excel (CSV)</button>
          <button type="button" className="admin-secondary-button" onClick={downloadPdf} disabled={!exportCostings.length}><Printer size={14} />Save as PDF</button>
        </div>
        {loading ? <div className="admin-empty-state">Loading kitchen costings...</div> : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>DATE</th><th>HOTEL / GUEST</th><th>BOOKING MEAL</th><th>ALLOCATED</th><th>SPENT</th><th>BALANCE</th><th>ACTIONS</th></tr></thead>
              <tbody>
                {filteredCostings.map((costing) => (
                  <tr key={costing.id}>
                    <td>{formatDate(costing.booking.date)}</td>
                    <td><b>{costing.hotel.name}</b><br />{costing.user.name}<small className="admin-costing-email">{costing.user.email}</small></td>
                    <td>{costing.meal.name || costing.meal.type}<small className="admin-costing-email">{costing.meal.type} · {costing.meal.time}</small></td>
                    <td>{formatMoney(costing.allocatedAmount)}</td>
                    <td>{formatMoney(costing.totalCost)}</td>
                    <td className={costing.balance >= 0 ? "admin-costing-positive" : "admin-costing-negative"}>
                      {costing.balance >= 0 ? "Surplus " : "Loss "}{formatMoney(Math.abs(costing.balance))}
                    </td>
                    <td><div className="admin-costing-row-actions">
                      <button type="button" className="admin-icon-button" aria-label={`View ${costing.user.name} costing`} onClick={() => setViewing(costing)}><Eye size={14} /></button>
                      <button type="button" className="admin-icon-button" aria-label={`Edit ${costing.user.name} costing`} onClick={() => editCosting(costing)}><Pencil size={14} /></button>
                      <button type="button" className="admin-icon-button danger" aria-label={`Delete ${costing.user.name} costing`} disabled={busy} onClick={() => void deleteCosting(costing)}><Trash2 size={14} /></button>
                    </div></td>
                  </tr>
                ))}
                {!filteredCostings.length && <tr><td colSpan={7} className="admin-empty-state">No kitchen costings match these filters.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {viewing && (
        <div className="admin-costing-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setViewing(null); }}>
          <section className="admin-card admin-costing-modal" role="dialog" aria-modal="true" aria-labelledby="admin-costing-modal-title">
            <div className="admin-card-heading">
              <div><h2 id="admin-costing-modal-title">{viewing.user.name} · {viewing.meal.name || viewing.meal.type}</h2><p>{viewing.hotel.name} · {formatDate(viewing.booking.date)} · {viewing.meal.time}</p></div>
              <button type="button" className="admin-icon-button" onClick={() => setViewing(null)} aria-label="Close costing details"><X size={16} /></button>
            </div>
            <div className="admin-table-wrap">
              <table className="admin-table"><thead><tr><th>INGREDIENT</th><th>QUANTITY</th><th>UNIT PRICE</th><th>TOTAL</th></tr></thead>
                <tbody>{viewing.ingredients.map((item) => <tr key={item.id}><td>{item.name}</td><td>{item.quantity} {item.unit}</td><td>{formatMoney(item.unitPrice)}</td><td>{formatMoney(item.total)}</td></tr>)}</tbody>
              </table>
            </div>
            <div className="admin-costing-summary">
              <span>Allocated <b>{formatMoney(viewing.allocatedAmount)}</b></span>
              <span>Total spent <b>{formatMoney(viewing.totalCost)}</b></span>
              <strong className={viewing.balance >= 0 ? "matched" : "mismatch"}>
                {viewing.balance >= 0 ? "Surplus remaining" : "Over budget / loss"} <b>{formatMoney(Math.abs(viewing.balance))}</b>
              </strong>
            </div>
          </section>
        </div>
      )}

      <section className="costing-print-sheet" aria-hidden="true">
        <h1>MenuPilot kitchen costings</h1>
        <p>{dateFilter ? `Booking date: ${formatDate(dateFilter)}` : "All booking dates"} · {exportUserId ? exportUsers.find((user) => user.id === exportUserId)?.name : "All users"}</p>
        <table>
          <thead><tr><th>Date</th><th>Hotel</th><th>Guest</th><th>Booking meal</th><th>Ingredients</th><th>Allocated</th><th>Spent</th><th>Balance</th></tr></thead>
          <tbody>{exportCostings.map((costing) => (
            <tr key={costing.id}>
              <td>{formatDate(costing.booking.date)}</td><td>{costing.hotel.name}</td><td>{costing.user.name}</td>
              <td>{costing.meal.name || costing.meal.type} · {costing.meal.time}</td>
              <td>{costing.ingredients.map((item) => `${item.name} (${item.quantity} ${item.unit})`).join(", ")}</td>
              <td>{formatMoney(costing.allocatedAmount)}</td><td>{formatMoney(costing.totalCost)}</td>
              <td>{costing.balance >= 0 ? "Surplus " : "Loss "}{formatMoney(Math.abs(costing.balance))}</td>
            </tr>
          ))}</tbody>
        </table>
      </section>
    </div>
  );
}
