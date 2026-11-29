"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Download, Plus, Printer, Save, Trash2 } from "lucide-react";
import { API_BASE_URL } from "../../../../../lib/api";

type CostingTask = {
  id: string;
  assignedTo: { id: string; name: string; email: string };
  booking: {
    id: string;
    date: string;
    guestCount: number;
    hotelName: string;
    guest: { id: string; name: string; email: string };
  };
  hotelName: string;
  recipeName: string;
  mealType: string;
  ingredients: string[];
  supplies: Array<{
    id: string;
    name: string;
    quantity: number | null;
    unit: string;
    received: boolean;
    actualQuantity: number | null;
    actualPrice: number | null;
  }>;
  foods: Array<{ name: string }>;
  drinks: Array<{ name: string }>;
  desserts: Array<{ name: string }>;
  costingStatus: "not_submitted" | "submitted" | "confirmed" | "cancelled";
  actualTotalPrice: number | null;
  costingHotelName: string;
  costingIngredients: Array<{ id: string; name: string; quantity: number; unit: string; unitPrice: number; total: number }>;
  otherExpenses: Array<{ id: string; name: string; quantity: number | null; amount: number }>;
  manualIngredientSpend: number | null;
  ingredientCostTotal: number;
  otherExpenseTotal: number;
  itemizedCostTotal: number;
  costVariance: number | null;
  ingredientSpendVariance: number | null;
  costComparison: "unavailable" | "matched" | "mismatch";
  instructions: string;
  notes: string;
  kitchenNotes: string;
  status: string;
};

type HotelEntry = { id: string; name: string; location: string };
type CostingDraft = {
  hotelName: string;
  manualIngredientSpend: string;
  ingredients: Array<{ name: string; quantity: string; unit: string; unitPrice: string }>;
  includeOtherExpenses: boolean;
  otherExpenses: Array<{ name: string; quantity: string; amount: string }>;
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

function createDraft(task: CostingTask, hotels: HotelEntry[]): CostingDraft {
  return {
    hotelName: hotels.some((hotel) => hotel.name === task.costingHotelName) ? task.costingHotelName : "",
    manualIngredientSpend: task.manualIngredientSpend == null ? "" : String(task.manualIngredientSpend),
    ingredients: task.costingIngredients.length
      ? task.costingIngredients.map((item) => ({
          name: item.name,
          quantity: String(item.quantity),
          unit: item.unit,
          unitPrice: String(item.unitPrice),
        }))
      : task.supplies.filter((item) => item.received).map((item) => ({
          name: item.name,
          quantity: item.actualQuantity == null
            ? item.quantity == null ? "" : String(item.quantity)
            : String(item.actualQuantity),
          unit: item.unit,
          unitPrice: "",
        })),
    includeOtherExpenses: task.otherExpenses.length > 0,
    otherExpenses: task.otherExpenses.map((item) => ({
      name: item.name,
      quantity: item.quantity == null ? "" : String(item.quantity),
      amount: String(item.amount),
    })),
  };
}

function calculateTotals(draft: CostingDraft) {
  const ingredientTotal = draft.ingredients.reduce((total, item) => {
    const quantity = Number(item.quantity);
    const unitPrice = Number(item.unitPrice);
    return total + (Number.isFinite(quantity) && Number.isFinite(unitPrice) ? quantity * unitPrice : 0);
  }, 0);
  const otherTotal = draft.includeOtherExpenses
    ? draft.otherExpenses.reduce((total, item) => {
        const amount = Number(item.amount);
        return total + (Number.isFinite(amount) ? amount : 0);
      }, 0)
    : 0;
  return { ingredientTotal, otherTotal, itemizedTotal: ingredientTotal + otherTotal };
}

export default function KitchenCostingTaskPage() {
  const { taskId } = useParams<{ taskId: string }>();
  const [task, setTask] = useState<CostingTask | null>(null);
  const [hotels, setHotels] = useState<HotelEntry[]>([]);
  const [draft, setDraft] = useState<CostingDraft | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [pageError, setPageError] = useState("");
  const [message, setMessage] = useState("");

  async function loadTask() {
    setPageError("");
    try {
      const [taskResult, hotelResult] = await Promise.all([
        request<{ task: CostingTask }>(`/admin/kitchen/tasks/${encodeURIComponent(taskId)}`),
        request<{ hotels: HotelEntry[] }>("/admin/hotels"),
      ]);
      setTask(taskResult.task);
      setHotels(hotelResult.hotels);
      setDraft(createDraft(taskResult.task, hotelResult.hotels));
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "Unable to load this kitchen task.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadTask();
  }, [taskId]);

  async function saveBreakdown(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!task || !draft) return;
    const expenses = draft.includeOtherExpenses ? draft.otherExpenses : [];
    if (!draft.ingredients.length && !expenses.length) {
      setPageError("Add at least one ingredient or other expense before saving.");
      return;
    }
    setBusy(true);
    setPageError("");
    setMessage("");
    try {
      await request(`/admin/kitchen/tasks/${task.id}/cost-breakdown`, {
        method: "PUT",
        body: JSON.stringify({
          costingHotelName: draft.hotelName,
          manualIngredientSpend: draft.manualIngredientSpend.trim()
            ? Number(draft.manualIngredientSpend)
            : null,
          costingIngredients: draft.ingredients.map((item) => ({
            name: item.name,
            quantity: Number(item.quantity),
            unit: item.unit,
            unitPrice: Number(item.unitPrice),
          })),
          otherExpenses: expenses.map((item) => ({
            name: item.name,
            quantity: item.quantity.trim() ? Number(item.quantity) : null,
            amount: Number(item.amount),
          })),
        }),
      });
      setMessage("Cost breakdown updated.");
      await loadTask();
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "Unable to save this cost breakdown.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteBreakdown() {
    if (!task || !window.confirm("Delete the admin cost entries for this task? The kitchen submission will remain.")) return;
    setBusy(true);
    setPageError("");
    setMessage("");
    try {
      await request(`/admin/kitchen/tasks/${task.id}/cost-breakdown`, { method: "DELETE" });
      setMessage("Admin cost entries deleted. The kitchen task and submission remain.");
      await loadTask();
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "Unable to delete these cost entries.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmKitchenTotal() {
    if (!task) return;
    setBusy(true);
    setPageError("");
    setMessage("");
    try {
      await request(`/admin/kitchen/tasks/${task.id}/costing`, { method: "PATCH" });
      setMessage("Kitchen-submitted total confirmed.");
      await loadTask();
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "Unable to confirm this kitchen total.");
    } finally {
      setBusy(false);
    }
  }

  function downloadExcel() {
    if (!task || !draft) return;
    const totals = calculateTotals(draft);
    const variance = task.actualTotalPrice === null ? null : totals.itemizedTotal - task.actualTotalPrice;
    const ingredientVariance = draft.manualIngredientSpend.trim()
      ? totals.ingredientTotal - Number(draft.manualIngredientSpend)
      : null;
    const rows: Array<Array<string | number>> = [
      ["MenuPilot cost comparison"],
      ["Hotel", draft.hotelName],
      ["Guest", task.booking.guest.name],
      ["Email", task.booking.guest.email],
      ["Booking meal type", task.mealType],
      ["Recipe", task.recipeName],
      ["Booking date", task.booking.date],
      ["Manual ingredient spend", draft.manualIngredientSpend],
      ["Calculated ingredient total", totals.ingredientTotal.toFixed(2)],
      ["Other expenses total", totals.otherTotal.toFixed(2)],
      ["Admin itemized total", totals.itemizedTotal.toFixed(2)],
      ["Kitchen submitted total", task.actualTotalPrice ?? ""],
      ["Itemized - kitchen variance", variance === null ? "" : variance.toFixed(2)],
      ["Calculated - manual ingredient spend", ingredientVariance === null ? "" : ingredientVariance.toFixed(2)],
      [],
      ["Ingredient", "Quantity", "Unit", "Unit price", "Line total"],
      ...draft.ingredients.map((item) => [
        item.name,
        item.quantity,
        item.unit,
        item.unitPrice,
        (Number(item.quantity) * Number(item.unitPrice)).toFixed(2),
      ]),
      [],
      ["Other expense", "Quantity (optional)", "Amount"],
      ...(draft.includeOtherExpenses ? draft.otherExpenses.map((item) => [item.name, item.quantity, item.amount]) : []),
    ];
    const csv = `\uFEFF${rows.map((row) => row.map((cell) => {
      const value = typeof cell === "string" && /^[\s]*[=+\-@]/.test(cell) ? `'${cell}` : String(cell);
      return `"${value.replace(/"/g, '""')}"`;
    }).join(",")).join("\r\n")}`;
    const file = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    const safeName = task.recipeName.trim().replace(/[^a-z0-9-]+/gi, "-").replace(/^-|-$/g, "") || "costing";
    link.href = url;
    link.download = `MenuPilot-${safeName}-${task.id.slice(-6)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const totals = draft ? calculateTotals(draft) : null;
  const overallVariance = task && totals && task.actualTotalPrice !== null
    ? totals.itemizedTotal - task.actualTotalPrice
    : null;
  const manualVariance = draft && totals && draft.manualIngredientSpend.trim()
    ? totals.ingredientTotal - Number(draft.manualIngredientSpend)
    : null;
  const hotelOptions = hotels.map((hotel) => hotel.name);

  return (
    <main className="admin-costing-page">
      <header className="dashboard-topbar">
        <div className="dashboard-breadcrumb"><Link href="/dashboard/admin"><ArrowLeft size={16} />Admin dashboard</Link><span>›</span><b>Kitchen costing task</b></div>
      </header>
      <div className="dashboard-content dashboard-section-content admin-content">
        <section className="dashboard-welcome">
          <div><div className="dashboard-eyebrow"><i /> COSTING DETAILS</div><h1>Kitchen task costing</h1><p>Review the team submission and update the itemized cost sheet.</p></div>
          <Link className="admin-secondary-button" href="/dashboard/admin">Back to admin</Link>
        </section>
        {pageError && <p className="dashboard-auth-error" role="alert">{pageError}</p>}
        {message && <p className="admin-success-message" role="status">{message}</p>}
        {loading ? <div className="admin-empty-state">Loading submitted task...</div> : task && draft && totals ? (
          <div className="admin-costing-workspace">
            <section className="admin-card admin-costing-detail">
              <div className="admin-card-heading">
                <div><h2>{task.recipeName}</h2><p>{task.booking.guest.name} · {task.mealType} · {formatDate(task.booking.date)}</p></div>
                <span className={`admin-status ${task.costingStatus}`}>{task.costingStatus}</span>
              </div>
              <div className="admin-costing-detail-grid">
                <div><b>Hotel</b><span>{task.hotelName}</span></div>
                <div><b>Guest</b><span>{task.booking.guest.name} · {task.booking.guest.email || "—"}</span></div>
                <div><b>Kitchen team member</b><span>{task.assignedTo.name}</span></div>
                <div><b>Booking</b><span>{formatDate(task.booking.date)} · {task.booking.guestCount} guests</span></div>
                <div><b>Foods</b><span>{task.foods.map((item) => item.name).join(", ") || "None"}</span></div>
                <div><b>Drinks</b><span>{task.drinks.map((item) => item.name).join(", ") || "None"}</span></div>
                <div><b>Desserts</b><span>{task.desserts.map((item) => item.name).join(", ") || "None"}</span></div>
              </div>
              <div className="admin-costing-submission">
                <b>Kitchen-submitted checklist and notes</b>
                {task.supplies.length ? task.supplies.map((item) => (
                  <span key={item.id}>{item.received ? "✔️" : "❌"} {item.name}{item.actualQuantity == null ? "" : ` · ${item.actualQuantity} ${item.unit}`}{item.actualPrice == null ? "" : ` · item price ${item.actualPrice}`}</span>
                )) : <span>{task.ingredients.join(", ") || "No ingredient checklist"}</span>}
                <span><b>Kitchen-submitted total:</b> {task.actualTotalPrice?.toFixed(2) ?? "—"}</span>
                {task.kitchenNotes && <span><b>Kitchen note:</b> {task.kitchenNotes}</span>}
                {task.instructions && <span><b>Recipe instructions:</b> {task.instructions}</span>}
                {task.notes && <span><b>Admin note:</b> {task.notes}</span>}
              </div>
              {task.costingStatus === "submitted" && <button type="button" className="admin-primary-button costing-screen-controls" disabled={busy} onClick={() => void confirmKitchenTotal()}>Confirm kitchen total</button>}
            </section>

            <section className="admin-card admin-costing-detail">
              <div className="admin-card-heading"><div><h2>Admin cost entries</h2><p>Enter ingredients and prices manually. Ingredient totals calculate automatically.</p></div></div>
              <form className="admin-costing-form" onSubmit={(event) => void saveBreakdown(event)}>
                <label>Hotel<select required value={draft.hotelName} onChange={(event) => setDraft((current) => current ? { ...current, hotelName: event.target.value } : current)}><option value="">Select a hotel</option>{hotelOptions.map((hotel) => <option value={hotel} key={hotel}>{hotel}</option>)}</select></label>
                <div className="admin-costing-entry-heading"><b>Ingredients</b><button type="button" className="admin-secondary-button" onClick={() => setDraft((current) => current ? { ...current, ingredients: [...current.ingredients, { name: "", quantity: "", unit: "", unitPrice: "" }] } : current)}><Plus size={14} />Add ingredient</button></div>
                {draft.ingredients.map((item, index) => (
                  <div className="admin-costing-ingredient-row" key={`ingredient-${index}`}>
                    <input aria-label="Ingredient name" required maxLength={100} placeholder="Ingredient name" value={item.name} onChange={(event) => setDraft((current) => current ? { ...current, ingredients: current.ingredients.map((entry, itemIndex) => itemIndex === index ? { ...entry, name: event.target.value } : entry) } : current)} />
                    <input aria-label="Ingredient quantity" required type="number" min="0.001" max="1000000" step="any" placeholder="Quantity" value={item.quantity} onChange={(event) => setDraft((current) => current ? { ...current, ingredients: current.ingredients.map((entry, itemIndex) => itemIndex === index ? { ...entry, quantity: event.target.value } : entry) } : current)} />
                    <input aria-label="Ingredient unit" maxLength={20} placeholder="Unit" value={item.unit} onChange={(event) => setDraft((current) => current ? { ...current, ingredients: current.ingredients.map((entry, itemIndex) => itemIndex === index ? { ...entry, unit: event.target.value } : entry) } : current)} />
                    <input aria-label="Ingredient unit price" required type="number" min="0" max="100000000" step="any" placeholder="Unit price" value={item.unitPrice} onChange={(event) => setDraft((current) => current ? { ...current, ingredients: current.ingredients.map((entry, itemIndex) => itemIndex === index ? { ...entry, unitPrice: event.target.value } : entry) } : current)} />
                    <span className="admin-costing-line-total">{((Number(item.quantity) || 0) * (Number(item.unitPrice) || 0)).toFixed(2)}</span>
                    <button type="button" className="admin-icon-button danger" aria-label="Remove ingredient" onClick={() => setDraft((current) => current ? { ...current, ingredients: current.ingredients.filter((_, itemIndex) => itemIndex !== index) } : current)}><Trash2 size={14} /></button>
                  </div>
                ))}
                {!draft.ingredients.length && <small className="admin-form-hint">Add the ingredients purchased for this booking meal.</small>}

                <label className="admin-costing-manual-spend">Manual amount spent on ingredients <small>Optional comparison amount</small>
                  <input type="number" min="0" max="100000000" step="any" placeholder="Enter actual ingredient spend" value={draft.manualIngredientSpend} onChange={(event) => setDraft((current) => current ? { ...current, manualIngredientSpend: event.target.value } : current)} />
                </label>

                <label className="admin-costing-other-toggle"><input type="checkbox" checked={draft.includeOtherExpenses} onChange={(event) => setDraft((current) => current ? { ...current, includeOtherExpenses: event.target.checked } : current)} />Add other hotel expenses</label>
                {draft.includeOtherExpenses && <>
                  <div className="admin-costing-entry-heading"><b>Other expenses</b><button type="button" className="admin-secondary-button" onClick={() => setDraft((current) => current ? { ...current, otherExpenses: [...current.otherExpenses, { name: "", quantity: "", amount: "" }] } : current)}><Plus size={14} />Add another expense</button></div>
                  {draft.otherExpenses.map((item, index) => (
                    <div className="admin-costing-expense-row" key={`expense-${index}`}>
                      <input aria-label="Other expense name" required maxLength={100} placeholder="Expense name" value={item.name} onChange={(event) => setDraft((current) => current ? { ...current, otherExpenses: current.otherExpenses.map((entry, itemIndex) => itemIndex === index ? { ...entry, name: event.target.value } : entry) } : current)} />
                      <input aria-label="Other expense quantity (optional)" type="number" min="0.001" max="1000000" step="any" placeholder="Quantity (optional)" value={item.quantity} onChange={(event) => setDraft((current) => current ? { ...current, otherExpenses: current.otherExpenses.map((entry, itemIndex) => itemIndex === index ? { ...entry, quantity: event.target.value } : entry) } : current)} />
                      <input aria-label="Other expense amount" required type="number" min="0" max="100000000" step="any" placeholder="Total price" value={item.amount} onChange={(event) => setDraft((current) => current ? { ...current, otherExpenses: current.otherExpenses.map((entry, itemIndex) => itemIndex === index ? { ...entry, amount: event.target.value } : entry) } : current)} />
                      <button type="button" className="admin-icon-button danger" aria-label="Remove other expense" onClick={() => setDraft((current) => current ? { ...current, otherExpenses: current.otherExpenses.filter((_, itemIndex) => itemIndex !== index) } : current)}><Trash2 size={14} /></button>
                    </div>
                  ))}
                  {!draft.otherExpenses.length && <small className="admin-form-hint">Add one or more additional expenses for this booking.</small>}
                </>}

                <div className="admin-costing-summary">
                  <span>Calculated ingredient total <b>{totals.ingredientTotal.toFixed(2)}</b></span>
                  <span>Manual ingredient spend <b>{draft.manualIngredientSpend.trim() ? Number(draft.manualIngredientSpend).toFixed(2) : "—"}</b></span>
                  <strong className={manualVariance === null ? "" : Math.abs(manualVariance) < 0.01 ? "matched" : "mismatch"}>
                    {manualVariance === null ? "Enter manual ingredient spend to compare" : `Ingredient difference · calculated minus manual ${manualVariance > 0 ? "+" : ""}${manualVariance.toFixed(2)}`}
                  </strong>
                  <span>Other expenses total <b>{totals.otherTotal.toFixed(2)}</b></span>
                  <span>Admin itemized total <b>{totals.itemizedTotal.toFixed(2)}</b></span>
                  <span>Kitchen submitted total <b>{task.actualTotalPrice?.toFixed(2) ?? "—"}</b></span>
                  <strong className={overallVariance === null ? "" : Math.abs(overallVariance) < 0.01 ? "matched" : "mismatch"}>
                    {overallVariance === null ? "Kitchen total is not available" : `Itemized vs kitchen · difference ${overallVariance > 0 ? "+" : ""}${overallVariance.toFixed(2)}`}
                  </strong>
                </div>
                <div className="admin-task-history-actions costing-screen-controls">
                  <button type="submit" className="admin-primary-button" disabled={busy}><Save size={14} />{busy ? "Saving..." : task.costingIngredients.length || task.otherExpenses.length ? "Update cost entries" : "Save cost entries"}</button>
                  {(task.costingIngredients.length > 0 || task.otherExpenses.length > 0 || task.manualIngredientSpend !== null) && <button type="button" className="admin-secondary-button danger" disabled={busy} onClick={() => void deleteBreakdown()}><Trash2 size={14} />Delete cost entries</button>}
                  <button type="button" className="admin-secondary-button" onClick={() => window.print()}><Printer size={14} />Print / save PDF</button>
                  <button type="button" className="admin-secondary-button" onClick={downloadExcel}><Download size={14} />Download Excel CSV</button>
                </div>
              </form>

              <div className="costing-print-sheet">
                <h1>MenuPilot cost comparison</h1>
                <p>{draft.hotelName} · {task.booking.guest.name} · {task.mealType} · {formatDate(task.booking.date)}</p>
                <p>Recipe: {task.recipeName}</p>
                <table><thead><tr><th>Ingredient</th><th>Quantity</th><th>Unit price</th><th>Total</th></tr></thead><tbody>
                  {draft.ingredients.map((item, index) => <tr key={`print-ingredient-${index}`}><td>{item.name}</td><td>{item.quantity} {item.unit}</td><td>{item.unitPrice}</td><td>{((Number(item.quantity) || 0) * (Number(item.unitPrice) || 0)).toFixed(2)}</td></tr>)}
                </tbody></table>
                {draft.includeOtherExpenses && <table><thead><tr><th>Other expense</th><th>Quantity</th><th>Amount</th></tr></thead><tbody>
                  {draft.otherExpenses.map((item, index) => <tr key={`print-expense-${index}`}><td>{item.name}</td><td>{item.quantity || "—"}</td><td>{item.amount}</td></tr>)}
                </tbody></table>}
                <p>Manual ingredient spend: {draft.manualIngredientSpend || "—"}</p>
                <p>Admin itemized total: {totals.itemizedTotal.toFixed(2)}</p>
                <p>Kitchen submitted total: {task.actualTotalPrice?.toFixed(2) ?? "—"}</p>
                <h2>Itemized vs kitchen difference: {overallVariance === null ? "Unavailable" : overallVariance.toFixed(2)}</h2>
              </div>
            </section>
          </div>
        ) : !pageError ? <div className="admin-empty-state">This kitchen task is unavailable.</div> : null}
      </div>
    </main>
  );
}
