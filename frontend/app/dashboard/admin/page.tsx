"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Apple,
  Bell,
  BookOpen,
  Building2,
  CalendarDays,
  ChefHat,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  Download,
  Eye,
  LayoutDashboard,
  LogOut,
  MessageCircle,
  MessageSquare,
  Menu as MenuIcon,
  Pencil,
  Plus,
  Printer,
  Save,
  Send,
  Trash2,
  ThumbsUp,
  Users,
  Utensils,
  X,
} from "lucide-react";
import { API_BASE_URL } from "../../../lib/api";

type AdminRole = "admin" | "kitchenTeam" | "guest";
type AdminTab = "overview" | "users" | "bookings" | "menus" | "feedback" | "catalog" | "hotels" | "kitchen" | "costing";
type MenuMealType = "Breakfast" | "Lunch" | "Tea time" | "Dinner" | "Barbecue" | "Other";
type BookingStatus = "pending" | "confirmed" | "preparing" | "completed" | "cancelled";

type AdminUser = {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  phone: string;
  guestCount: number;
  childrenCount: number;
};

type AdminUserDraft = Pick<AdminUser, "name" | "email" | "role">;

type AdminBooking = {
  id: string;
  guest: { id: string; name: string; email: string };
  date: string;
  status: BookingStatus;
  hotel: { id: string; name: string; location: string };
  guestCount: number;
  childrenCount: number;
  driverCount: number;
  guideCount: number;
  meals: Array<{
    type: string;
    name?: string;
    time: string;
    foods: Array<{ name: string }>;
    drinks: Array<{ name: string }>;
    desserts: Array<{ name: string }>;
    ingredients: Array<{ name: string }>;
    hasIngredients: boolean;
  }>;
  isVegetarian: boolean;
  hasAllergies: boolean;
  allergyCount: number;
  notes: string;
};

type CatalogEntry = { id: string; name: string };
type HotelEntry = {
  id: string;
  name: string;
  location: string;
  description: string;
  contactName: string;
  phone: string;
  email: string;
};

type MenuEntry = {
  id: string;
  hotelName: string;
  foods: string[];
  drinks: string[];
  desserts: string[];
  mealType: MenuMealType;
  description: string;
};

type GuestFeedback = {
  id: string;
  name: string;
  email: string;
  feedback: string;
  reply: string;
  liked: boolean;
  updatedAt: string;
};

type KitchenTask = {
  id: string;
  assignedTo: { id: string; name: string; email: string };
  booking: { id: string; date: string; guestCount: number };
  hotelName: string;
  recipeName: string;
  mealType: string;
  description: string;
  ingredients: string[];
  supplies: Array<{ id: string; ingredientId: string; name: string; quantity: number | null; unit: string; received: boolean; actualQuantity: number | null; actualPrice: number | null }>;
  foods: Array<{ name: string }>;
  drinks: Array<{ name: string }>;
  desserts: Array<{ name: string }>;
  guestIngredients: Array<{ name: string }>;
  isVegetarian: boolean;
  hasAllergies: boolean;
  allergyCount: number;
  mealIndex: number | null;
  costingStatus: "not_submitted" | "submitted" | "confirmed" | "cancelled";
  actualTotalPrice: number | null;
  costingHotelName: string;
  costingIngredients: Array<{ id: string; name: string; quantity: number; unit: string; unitPrice: number; total: number }>;
  otherExpenses: Array<{ id: string; name: string; quantity: number | null; amount: number }>;
  ingredientCostTotal: number;
  otherExpenseTotal: number;
  itemizedCostTotal: number;
  costVariance: number | null;
  costComparison: "unavailable" | "matched" | "mismatch";
  instructions: string;
  notes: string;
  kitchenNotes: string;
  status: string;
};

type KitchenTaskDraft = {
  assignedTo: string;
  recipeName: string;
  instructions: string;
  notes: string;
  supplies: Array<{ id: string; name: string; quantity: string; unit: string }>;
};

type CostingDraft = {
  hotelName: string;
  ingredients: Array<{ name: string; quantity: string; unit: string; unitPrice: string }>;
  otherExpenses: Array<{ name: string; quantity: string; amount: string }>;
};

type MenuForm = {
  hotelName: string;
  mealType: MenuMealType;
  foods: string[];
  drinks: string[];
  desserts: string[];
  description: string;
};

type MenuCategory = "foods" | "drinks" | "desserts";

const mealTypes: MenuMealType[] = ["Breakfast", "Lunch", "Tea time", "Dinner", "Barbecue", "Other"];
const bookingStatuses: BookingStatus[] = ["pending", "confirmed", "preparing", "completed", "cancelled"];

const tabs: Array<{ id: AdminTab; label: string; Icon: typeof LayoutDashboard }> = [
  { id: "overview", label: "Overview", Icon: LayoutDashboard },
  { id: "users", label: "User management", Icon: Users },
  { id: "bookings", label: "Booking management", Icon: CalendarDays },
  { id: "menus", label: "Menu management", Icon: Utensils },
  { id: "feedback", label: "Guest feedback", Icon: MessageSquare },
  { id: "catalog", label: "Foods, drinks & ingredients", Icon: Apple },
  { id: "hotels", label: "Hotel management", Icon: Building2 },
  { id: "kitchen", label: "Kitchen team", Icon: ChefHat },
  { id: "costing", label: "Costing management", Icon: Save },
];

const blankMenuForm: MenuForm = {
  hotelName: "",
  mealType: "Breakfast",
  foods: [],
  drinks: [],
  desserts: [],
  description: "",
};

const blankHotelForm = { name: "", location: "", description: "", contactName: "", phone: "", email: "" };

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

export default function AdminDashboardPage() {
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [adminName, setAdminName] = useState("Administrator");
  const [adminId, setAdminId] = useState("");
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [userDrafts, setUserDrafts] = useState<Record<string, AdminUserDraft>>({});
  const [bookings, setBookings] = useState<AdminBooking[]>([]);
  const [menus, setMenus] = useState<MenuEntry[]>([]);
  const [feedback, setFeedback] = useState<GuestFeedback[]>([]);
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<string, string>>({});
  const [foods, setFoods] = useState<CatalogEntry[]>([]);
  const [drinks, setDrinks] = useState<CatalogEntry[]>([]);
  const [ingredients, setIngredients] = useState<CatalogEntry[]>([]);
  const [hotels, setHotels] = useState<HotelEntry[]>([]);
  const [tasks, setTasks] = useState<KitchenTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [pageError, setPageError] = useState("");
  const [message, setMessage] = useState("");
  const [editingMenuId, setEditingMenuId] = useState("");
  const [menuForm, setMenuForm] = useState<MenuForm>(blankMenuForm);
  const [menuFoodInput, setMenuFoodInput] = useState("");
  const [menuDrinkInput, setMenuDrinkInput] = useState("");
  const [menuDessertInput, setMenuDessertInput] = useState("");
  const [foodName, setFoodName] = useState("");
  const [drinkName, setDrinkName] = useState("");
  const [ingredientName, setIngredientName] = useState("");
  const [editingFoodId, setEditingFoodId] = useState("");
  const [editingDrinkId, setEditingDrinkId] = useState("");
  const [editingIngredientId, setEditingIngredientId] = useState("");
  const [editingHotelId, setEditingHotelId] = useState("");
  const [hotelForm, setHotelForm] = useState(blankHotelForm);
  const [selectedBooking, setSelectedBooking] = useState<AdminBooking | null>(null);
  const [taskForm, setTaskForm] = useState({
    assignedTo: "",
    bookingId: "",
    mealIndex: "",
    recipeName: "",
    instructions: "",
    notes: "",
  });
  const [ingredientSearch, setIngredientSearch] = useState("");
  const [plannedSupplies, setPlannedSupplies] = useState<Array<{ id: string; name: string; quantity: string; unit: string }>>([]);
  const [editingKitchenTaskId, setEditingKitchenTaskId] = useState("");
  const [kitchenTaskDraft, setKitchenTaskDraft] = useState<KitchenTaskDraft | null>(null);
  const [costingGuestSearch, setCostingGuestSearch] = useState("");
  const [costingMealFilter, setCostingMealFilter] = useState("");
  const [costingHotelFilter, setCostingHotelFilter] = useState("");
  const [selectedCostingTaskId, setSelectedCostingTaskId] = useState("");
  const [costingDraft, setCostingDraft] = useState<CostingDraft | null>(null);
  const router = useRouter();

  async function loadData(showLoading = true) {
    if (showLoading) setLoading(true);
    setPageError("");
    try {
      const [account, userResult, bookingResult, menuResult, feedbackResult, foodResult, drinkResult, ingredientResult, hotelResult, taskResult] = await Promise.all([
        request<{ user: { id: string; name: string } }>("/auth/me"),
        request<{ users: AdminUser[] }>("/admin/users"),
        request<{ bookings: AdminBooking[] }>("/admin/bookings"),
        request<{ menus: MenuEntry[] }>("/admin/menus"),
        request<{ feedback: GuestFeedback[] }>("/feedback"),
        request<{ foods: CatalogEntry[] }>("/admin/foods"),
        request<{ drinks: CatalogEntry[] }>("/admin/drinks"),
        request<{ ingredients: CatalogEntry[] }>("/admin/ingredients"),
        request<{ hotels: HotelEntry[] }>("/admin/hotels"),
        request<{ tasks: KitchenTask[] }>("/admin/kitchen/tasks"),
      ]);
      setAdminName(account.user.name);
      setAdminId(account.user.id);
      setUsers(userResult.users);
      setUserDrafts(Object.fromEntries(userResult.users.map((user) => [
        user.id,
        { name: user.name, email: user.email, role: user.role },
      ])));
      setBookings(bookingResult.bookings);
      setMenus(menuResult.menus);
      setFeedback(feedbackResult.feedback);
      setFeedbackDrafts(Object.fromEntries(feedbackResult.feedback.map((entry) => [entry.id, entry.reply])));
      setFoods(foodResult.foods);
      setDrinks(drinkResult.drinks);
      setIngredients(ingredientResult.ingredients);
      setHotels(hotelResult.hotels);
      setTasks(taskResult.tasks);
      setMenuForm((current) => ({
        ...current,
        hotelName: current.hotelName || hotelResult.hotels[0]?.name || "",
      }));
      setTaskForm((current) => ({
        ...current,
        assignedTo: current.assignedTo || userResult.users.find((user) => user.role === "kitchenTeam")?.id || "",
        bookingId: current.bookingId || bookingResult.bookings[0]?.id || "",
        mealIndex: current.mealIndex || (bookingResult.bookings[0]?.meals.length ? "0" : ""),
      }));
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "Unable to load admin data.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);

  async function saveUser(user: AdminUser) {
    const draft = userDrafts[user.id];
    if (!draft) return;
    setBusy(true);
    setPageError("");
    setMessage("");
    try {
      await request(`/admin/users/${user.id}`, {
        method: "PUT",
        body: JSON.stringify(draft),
      });
      setMessage(`${draft.name}'s account has been updated.`);
      await loadData(false);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "Unable to update this user.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteUser(user: AdminUser) {
    if (!window.confirm(`Delete the account for ${user.name}?`)) return;
    setBusy(true);
    setPageError("");
    setMessage("");
    try {
      await request(`/admin/users/${user.id}`, { method: "DELETE" });
      setMessage(`${user.name}'s account has been deleted.`);
      await loadData(false);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "Unable to delete this user.");
    } finally {
      setBusy(false);
    }
  }

  async function updateBookingStatus(bookingId: string, status: BookingStatus) {
    setBusy(true);
    setPageError("");
    setMessage("");
    try {
      await request(`/admin/bookings/${bookingId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setMessage("Booking status updated.");
      await loadData(false);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "Unable to update booking status.");
    } finally {
      setBusy(false);
    }
  }

  async function saveCatalogEntry(kind: "food" | "drink" | "ingredient", name: string, id: string) {
    setBusy(true);
    setPageError("");
    setMessage("");
    try {
      const resource = kind === "food" ? "foods" : kind === "drink" ? "drinks" : "ingredients";
      await request(id ? `/admin/${resource}/${id}` : `/admin/${resource}`, {
        method: id ? "PUT" : "POST",
        body: JSON.stringify({ name }),
      });
      const label = kind === "food" ? "Food" : kind === "drink" ? "Drink" : "Ingredient";
      setMessage(`${label} ${id ? "updated" : "added"}.`);
      if (kind === "food") {
        setFoodName("");
        setEditingFoodId("");
      } else if (kind === "drink") {
        setDrinkName("");
        setEditingDrinkId("");
      } else {
        setIngredientName("");
        setEditingIngredientId("");
      }
      await loadData(false);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : `Unable to save this ${kind}.`);
    } finally {
      setBusy(false);
    }
  }

  async function deleteCatalogEntry(kind: "food" | "drink" | "ingredient", entry: CatalogEntry) {
    if (!window.confirm(`Remove "${entry.name}" from the ${kind} catalog?`)) return;
    setBusy(true);
    setPageError("");
    setMessage("");
    try {
      const resource = kind === "food" ? "foods" : kind === "drink" ? "drinks" : "ingredients";
      await request(`/admin/${resource}/${entry.id}`, { method: "DELETE" });
      setMessage(`${kind === "food" ? "Food" : kind === "drink" ? "Drink" : "Ingredient"} removed.`);
      await loadData(false);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : `Unable to remove this ${kind}.`);
    } finally {
      setBusy(false);
    }
  }

  async function saveHotel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setPageError("");
    setMessage("");
    try {
      await request(editingHotelId ? `/admin/hotels/${editingHotelId}` : "/admin/hotels", {
        method: editingHotelId ? "PUT" : "POST",
        body: JSON.stringify(hotelForm),
      });
      setMessage(editingHotelId ? "Hotel details updated." : "Hotel added.");
      setEditingHotelId("");
      setHotelForm(blankHotelForm);
      await loadData(false);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "Unable to save hotel details.");
    } finally {
      setBusy(false);
    }
  }

  function editHotel(hotel: HotelEntry) {
    setEditingHotelId(hotel.id);
    setHotelForm({
      name: hotel.name,
      location: hotel.location,
      description: hotel.description,
      contactName: hotel.contactName,
      phone: hotel.phone,
      email: hotel.email,
    });
    setActiveTab("hotels");
  }

  async function deleteHotel(hotel: HotelEntry) {
    if (!window.confirm(`Delete "${hotel.name}"?`)) return;
    setBusy(true);
    setPageError("");
    setMessage("");
    try {
      await request(`/admin/hotels/${hotel.id}`, { method: "DELETE" });
      setMessage("Hotel deleted.");
      if (editingHotelId === hotel.id) {
        setEditingHotelId("");
        setHotelForm(blankHotelForm);
      }
      await loadData(false);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "Unable to delete this hotel.");
    } finally {
      setBusy(false);
    }
  }

  function editMenu(menu: MenuEntry) {
    setEditingMenuId(menu.id);
    setMenuForm({
      hotelName: menu.hotelName,
      mealType: menu.mealType,
      foods: menu.foods || [],
      drinks: menu.drinks || [],
      desserts: menu.desserts || [],
      description: menu.description,
    });
    setMenuFoodInput("");
    setMenuDrinkInput("");
    setMenuDessertInput("");
    setActiveTab("menus");
  }

  function resetMenuForm() {
    setEditingMenuId("");
    setMenuForm(blankMenuForm);
    setMenuFoodInput("");
    setMenuDrinkInput("");
    setMenuDessertInput("");
  }

  function addMenuRecipe(category: MenuCategory, input: string, setInput: (value: string) => void) {
    const name = input.trim().replace(/\s+/g, " ");
    if (!name) return;
    if ([...menuForm.foods, ...menuForm.drinks, ...menuForm.desserts]
      .some((recipeName) => recipeName.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      const label = category === "foods" ? "food" : category === "drinks" ? "drink" : "dessert";
      setPageError(`That ${label} name is already in this meal type.`);
      return;
    }
    setPageError("");
    setMenuForm((form) => ({ ...form, [category]: [...form[category], name] }));
    setInput("");
  }

  async function saveMenu(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (menuForm.foods.length + menuForm.drinks.length + menuForm.desserts.length === 0) {
      setPageError("Add at least one food, drink, or dessert before saving.");
      return;
    }
    setBusy(true);
    setPageError("");
    setMessage("");
    const body = JSON.stringify({
      hotelName: menuForm.hotelName,
      mealType: menuForm.mealType,
      foods: menuForm.foods,
      drinks: menuForm.drinks,
      desserts: menuForm.desserts,
      description: menuForm.description,
    });
    try {
      await request(editingMenuId ? `/admin/menus/${editingMenuId}` : "/admin/menus", {
        method: editingMenuId ? "PUT" : "POST",
        body,
      });
      setMessage(editingMenuId ? "Menu updated." : "Menu created.");
      resetMenuForm();
      await loadData(false);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "Unable to save this menu.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteMenu(menu: MenuEntry) {
    if (!window.confirm(`Delete the ${menu.mealType} menu for ${menu.hotelName}?`)) return;
    setBusy(true);
    setPageError("");
    setMessage("");
    try {
      await request(`/admin/menus/${menu.id}`, { method: "DELETE" });
      setMessage("Menu deleted.");
      if (editingMenuId === menu.id) resetMenuForm();
      await loadData(false);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "Unable to delete this menu.");
    } finally {
      setBusy(false);
    }
  }

  async function saveFeedbackReply(entry: GuestFeedback) {
    const reply = (feedbackDrafts[entry.id] || "").trim();
    if (!reply) {
      setPageError("Enter a reply before sending it.");
      return;
    }
    setBusy(true);
    setPageError("");
    setMessage("");
    try {
      const result = await request<{ feedback: GuestFeedback }>(`/feedback/${entry.id}/reply`, {
        method: "PATCH",
        body: JSON.stringify({ reply }),
      });
      setFeedback((current) => current.map((item) => item.id === entry.id ? result.feedback : item));
      setFeedbackDrafts((current) => ({ ...current, [entry.id]: result.feedback.reply }));
      setMessage(`Reply saved for ${entry.name}.`);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "Unable to save this reply.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleFeedbackLike(entry: GuestFeedback) {
    setBusy(true);
    setPageError("");
    setMessage("");
    try {
      const result = await request<{ feedback: GuestFeedback }>(`/feedback/${entry.id}/like`, {
        method: "PATCH",
        body: JSON.stringify({ liked: !entry.liked }),
      });
      setFeedback((current) => current.map((item) => item.id === entry.id ? result.feedback : item));
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "Unable to update this feedback.");
    } finally {
      setBusy(false);
    }
  }

  async function dispatchKitchenTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setPageError("");
    setMessage("");
    try {
      await request("/admin/kitchen/meal-tasks", {
        method: "POST",
        body: JSON.stringify({
          ...taskForm,
          mealIndex: Number(taskForm.mealIndex),
          supplies: plannedSupplies.map((supply) => ({
            ...(supply.id ? { ingredientId: supply.id } : {}),
            name: supply.name,
            quantity: supply.quantity.trim() ? Number(supply.quantity) : null,
            unit: supply.unit,
          })),
        }),
      });
      setMessage("Meal recipe and supply list sent to the kitchen team.");
      setTaskForm((current) => ({ ...current, recipeName: "", instructions: "", notes: "" }));
      setPlannedSupplies([]);
      setIngredientSearch("");
      await loadData(false);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "Unable to send the kitchen task.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmKitchenCost(task: KitchenTask) {
    setBusy(true);
    setPageError("");
    setMessage("");
    try {
      await request(`/admin/kitchen/tasks/${task.id}/costing`, { method: "PATCH" });
      setMessage(`Costing confirmed for ${task.recipeName}.`);
      await loadData(false);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "Unable to confirm this kitchen cost.");
    } finally {
      setBusy(false);
    }
  }

  function makeCostingDraft(task: KitchenTask): CostingDraft {
    return {
      hotelName: task.costingHotelName || task.hotelName,
      ingredients: task.costingIngredients.length
        ? task.costingIngredients.map((item) => ({
            name: item.name,
            quantity: String(item.quantity),
            unit: item.unit,
            unitPrice: String(item.unitPrice),
          }))
        : task.supplies.filter((item) => item.received).map((item) => ({
            name: item.name,
            quantity: item.actualQuantity === null
              ? item.quantity === null ? "" : String(item.quantity)
              : String(item.actualQuantity),
            unit: item.unit,
            unitPrice: "",
          })),
      otherExpenses: task.otherExpenses.map((item) => ({
        name: item.name,
        quantity: item.quantity === null ? "" : String(item.quantity),
        amount: String(item.amount),
      })),
    };
  }

  function openCostingTask(task: KitchenTask) {
    setSelectedCostingTaskId(task.id);
    setCostingDraft(makeCostingDraft(task));
  }

  function costingTotals(draft: CostingDraft) {
    const ingredientTotal = draft.ingredients.reduce((total, item) => {
      const quantity = Number(item.quantity);
      const unitPrice = Number(item.unitPrice);
      return total + (Number.isFinite(quantity) && Number.isFinite(unitPrice) ? quantity * unitPrice : 0);
    }, 0);
    const otherTotal = draft.otherExpenses.reduce((total, item) => {
      const amount = Number(item.amount);
      return total + (Number.isFinite(amount) ? amount : 0);
    }, 0);
    return { ingredientTotal, otherTotal, itemizedTotal: ingredientTotal + otherTotal };
  }

  async function saveCostBreakdown(task: KitchenTask, event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!costingDraft) return;
    setBusy(true);
    setPageError("");
    setMessage("");
    try {
      await request(`/admin/kitchen/tasks/${task.id}/cost-breakdown`, {
        method: "PUT",
        body: JSON.stringify({
          costingHotelName: costingDraft.hotelName,
          costingIngredients: costingDraft.ingredients.map((item) => ({
            name: item.name,
            quantity: Number(item.quantity),
            unit: item.unit,
            unitPrice: Number(item.unitPrice),
          })),
          otherExpenses: costingDraft.otherExpenses.map((item) => ({
            name: item.name,
            quantity: item.quantity.trim() ? Number(item.quantity) : null,
            amount: Number(item.amount),
          })),
        }),
      });
      setMessage(`Cost breakdown saved for ${task.mealType} · ${task.recipeName}.`);
      await loadData(false);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "Unable to save this cost breakdown.");
    } finally {
      setBusy(false);
    }
  }

  function downloadCostingExcel(task: KitchenTask, draft: CostingDraft) {
    const totals = costingTotals(draft);
    const variance = task.actualTotalPrice === null ? null : totals.itemizedTotal - task.actualTotalPrice;
    const rows: Array<Array<string | number>> = [
      ["MenuPilot cost comparison"],
      ["Hotel", draft.hotelName],
      ["Guest", bookings.find((booking) => booking.id === task.booking.id)?.guest.name || "Guest"],
      ["Meal type", task.mealType],
      ["Recipe", task.recipeName],
      ["Booking date", task.booking.date],
      ["Kitchen submitted total", task.actualTotalPrice ?? ""],
      ["Ingredient total", totals.ingredientTotal.toFixed(2)],
      ["Other expenses total", totals.otherTotal.toFixed(2)],
      ["Admin itemized total", totals.itemizedTotal.toFixed(2)],
      ["Variance (itemized - kitchen submitted)", variance === null ? "" : variance.toFixed(2)],
      ["Comparison", variance === null ? "Unavailable" : Math.abs(variance) < 0.01 ? "Matched" : "Mismatch"],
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
      ...draft.otherExpenses.map((item) => [item.name, item.quantity, item.amount]),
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

  function editKitchenTask(task: KitchenTask) {
    setEditingKitchenTaskId(task.id);
    setKitchenTaskDraft({
      assignedTo: task.assignedTo.id,
      recipeName: task.recipeName,
      instructions: task.instructions,
      notes: task.notes,
      supplies: task.supplies.map((supply) => ({
        id: supply.id,
        name: supply.name,
        quantity: supply.quantity === null || supply.quantity === undefined ? "" : String(supply.quantity),
        unit: supply.unit,
      })),
    });
  }

  async function saveKitchenTask(task: KitchenTask, event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!kitchenTaskDraft) return;
    setBusy(true);
    setPageError("");
    setMessage("");
    try {
      await request(`/admin/kitchen/tasks/${task.id}`, {
        method: "PUT",
        body: JSON.stringify({
          ...kitchenTaskDraft,
          supplies: kitchenTaskDraft.supplies.map((supply) => ({
            id: supply.id,
            quantity: supply.quantity.trim() ? Number(supply.quantity) : null,
            unit: supply.unit.trim(),
          })),
        }),
      });
      setMessage(`Kitchen task "${task.recipeName}" updated. The kitchen checklist and costing were reset.`);
      setEditingKitchenTaskId("");
      setKitchenTaskDraft(null);
      await loadData(false);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "Unable to update this kitchen task.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteKitchenTask(task: KitchenTask) {
    if (!window.confirm(`Delete the kitchen task "${task.recipeName}"?`)) return;
    setBusy(true);
    setPageError("");
    setMessage("");
    try {
      await request(`/admin/kitchen/tasks/${task.id}`, { method: "DELETE" });
      setMessage(`Kitchen task "${task.recipeName}" deleted.`);
      if (editingKitchenTaskId === task.id) {
        setEditingKitchenTaskId("");
        setKitchenTaskDraft(null);
      }
      await loadData(false);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "Unable to delete this kitchen task.");
    } finally {
      setBusy(false);
    }
  }

  function addPlannedSupply(entry: CatalogEntry | null, freeformName = "") {
    const name = entry?.name || freeformName.trim().replace(/\s+/g, " ");
    if (!name || plannedSupplies.some((supply) => supply.name.toLowerCase() === name.toLowerCase())) return;
    setPlannedSupplies((current) => [
      ...current,
      { id: entry?.id || "", name, quantity: "", unit: "" },
    ]);
    setIngredientSearch("");
  }

  async function signOut() {
    setSigningOut(true);
    setPageError("");
    try {
      await request("/auth/logout", { method: "POST" });
      router.replace("/");
      router.refresh();
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "Unable to sign out.");
      setSigningOut(false);
    }
  }

  const kitchenUsers = users.filter((user) => user.role === "kitchenTeam");
  const initials = adminName.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toUpperCase() || "AD";
  const costingTasks = tasks.filter((task) => task.costingStatus === "submitted" || task.costingStatus === "confirmed");
  const costingMealOptions = [...new Set(costingTasks.map((task) => task.mealType).filter(Boolean))].sort();
  const costingHotels = [...new Set(costingTasks.map((task) => task.hotelName).filter(Boolean))];
  const filteredCostingTasks = costingTasks.filter((task) => {
    const guest = bookings.find((booking) => booking.id === task.booking.id)?.guest;
    const search = costingGuestSearch.trim().toLocaleLowerCase();
    return (!costingMealFilter || task.mealType === costingMealFilter) &&
      (!costingHotelFilter || task.hotelName === costingHotelFilter) &&
      (!search || `${guest?.name || ""} ${guest?.email || ""}`.toLocaleLowerCase().includes(search));
  });
  const selectedCostingTask = costingTasks.find((task) => task.id === selectedCostingTaskId) || null;

  return (
    <main className="guest-dashboard admin-dashboard">
      {sidebarOpen && <button className="dashboard-scrim" onClick={() => setSidebarOpen(false)} aria-label="Close navigation" />}
      <aside className={`guest-sidebar${sidebarOpen ? " is-open" : ""}`}>
        <Link className="dashboard-brand" href="/dashboard/admin">
          <span className="dashboard-brand-icon" aria-hidden="true" />
          <span>Menu<span>Pilot</span><small>ADMIN CONSOLE</small></span>
        </Link>
        <button className="dashboard-sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="Close navigation"><X size={19} /></button>
        <div className="guest-profile">
          <span className="guest-avatar">{initials}</span>
          <span><b>{adminName}</b><small>Administrator</small></span>
        </div>
        <div className="sidebar-label">MANAGEMENT</div>
        <nav className="dashboard-nav" aria-label="Admin management">
          {tabs.map(({ id, label, Icon }) => (
            <button
              type="button"
              key={id}
              className={activeTab === id ? "active" : ""}
              aria-current={activeTab === id ? "page" : undefined}
              onClick={() => { setActiveTab(id); setSidebarOpen(false); setPageError(""); setMessage(""); }}
            >
              <Icon size={18} /><span>{label}</span>
            </button>
          ))}
          <Link href="/dashboard/chat" onClick={() => setSidebarOpen(false)}>
            <MessageCircle size={18} /><span>Team chat</span>
          </Link>
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-help"><span className="help-icon"><CircleHelp size={17} /></span><div><b>Admin console</b><small>Manage your operations.</small></div><ArrowUpRight size={16} /></div>
          <button className="sidebar-logout" onClick={signOut} disabled={signingOut}><LogOut size={17} /> {signingOut ? "Signing out..." : "Sign out"}</button>
        </div>
      </aside>

      <section className="dashboard-main">
        <header className="dashboard-topbar">
          <div className="dashboard-breadcrumb">
            <button className="dashboard-menu-toggle" onClick={() => setSidebarOpen(true)} aria-label="Open navigation"><MenuIcon size={20} /></button>
            <span>Admin</span><ChevronRight size={15} /><b>{tabs.find((tab) => tab.id === activeTab)?.label}</b>
          </div>
          <div className="dashboard-top-actions">
            <span className="dashboard-date">MenuPilot administration</span>
            <button className="dashboard-bell" aria-label="Admin account"><Bell size={19} /></button>
            <div className="dashboard-account"><span className="top-avatar">{initials}</span><span className="dashboard-account-info"><b>{adminName}</b><small>Administrator</small></span></div>
            <button className="dashboard-logout" onClick={signOut} disabled={signingOut} aria-label={signingOut ? "Signing out..." : "Sign out"} title={signingOut ? "Signing out..." : "Sign out"}>
              <LogOut size={15} /><span>{signingOut ? "Signing out..." : "Sign out"}</span>
            </button>
          </div>
        </header>

        <div className="dashboard-content dashboard-section-content admin-content">
          <section className="dashboard-welcome">
            <div>
              <div className="dashboard-eyebrow"><i /> MENUPILOT OPERATIONS</div>
              <h1>{tabs.find((tab) => tab.id === activeTab)?.label}</h1>
              <p>Manage accounts, bookings, property menus and kitchen preparation.</p>
            </div>
          </section>
          {pageError && <p className="dashboard-auth-error" role="alert">{pageError}</p>}
          {message && <p className="admin-success-message" role="status">{message}</p>}
          {loading ? <section className="admin-empty-state">Loading management data...</section> : (
            <>
              {activeTab === "overview" && (
                <section className="admin-overview-grid">
                  {[
                    { label: "Total accounts", value: users.length, Icon: Users },
                    { label: "Active bookings", value: bookings.filter((booking) => !["completed", "cancelled"].includes(booking.status)).length, Icon: CalendarDays },
                    { label: "Menu recipes", value: menus.length, Icon: BookOpen },
                    { label: "Kitchen tasks", value: tasks.filter((task) => !["ready", "cancelled"].includes(task.status)).length, Icon: ChefHat },
                    { label: "Hotels", value: hotels.length, Icon: Building2 },
                    { label: "Foods & ingredients", value: foods.length + ingredients.length, Icon: Apple },
                  ].map(({ label, value, Icon }) => (
                    <article className="admin-stat-card" key={label}><span><Icon size={18} /></span><small>{label}</small><b>{value}</b></article>
                  ))}
                  <section className="admin-card admin-overview-card">
                    <div className="admin-card-heading"><div><h2>Recent bookings</h2><p>Latest guest plans across your properties.</p></div><button type="button" className="admin-text-button" onClick={() => setActiveTab("bookings")}>Manage bookings <ChevronRight size={14} /></button></div>
                    {bookings.slice(0, 5).map((booking) => (
                      <div className="admin-list-row" key={booking.id}><div><b>{booking.guest.name}</b><small>{formatDate(booking.date)} · {booking.guestCount} guests</small></div><span className={`admin-status ${booking.status}`}>{booking.status}</span></div>
                    ))}
                    {!bookings.length && <p className="admin-empty-state">No bookings have been submitted yet.</p>}
                  </section>
                  <section className="admin-card admin-overview-card">
                    <div className="admin-card-heading"><div><h2>Kitchen team</h2><p>Work sent for preparation.</p></div><button type="button" className="admin-text-button" onClick={() => setActiveTab("kitchen")}>Open kitchen <ChevronRight size={14} /></button></div>
                    {tasks.slice(0, 5).map((task) => (
                      <div className="admin-list-row" key={task.id}><div><b>{task.recipeName}</b><small>{task.assignedTo.name} · {formatDate(task.booking.date)}</small></div><span className={`admin-status ${task.status}`}>{task.status}</span></div>
                    ))}
                    {!tasks.length && <p className="admin-empty-state">No kitchen tasks sent yet.</p>}
                  </section>
                </section>
              )}

              {activeTab === "users" && (
                <section className="admin-card">
                  <div className="admin-card-heading"><div><h2>User accounts</h2><p>Change account access between admin, kitchen team and guest.</p></div><span className="booking-total">{users.length} accounts</span></div>
                  <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>USER</th><th>CONTACT</th><th>GUESTS</th><th>ROLE</th><th>ACTIONS</th></tr></thead><tbody>
                    {users.map((user) => (
                      <tr key={user.id}>
                        <td>
                          <input aria-label={`Name for ${user.name}`} value={userDrafts[user.id]?.name ?? user.name} maxLength={100} onChange={(event) => setUserDrafts((current) => ({ ...current, [user.id]: { ...current[user.id], name: event.target.value, email: current[user.id]?.email ?? user.email, role: current[user.id]?.role ?? user.role } }))} />
                          <input aria-label={`Email for ${user.name}`} type="email" value={userDrafts[user.id]?.email ?? user.email} maxLength={254} onChange={(event) => setUserDrafts((current) => ({ ...current, [user.id]: { ...current[user.id], name: current[user.id]?.name ?? user.name, email: event.target.value, role: current[user.id]?.role ?? user.role } }))} />
                        </td>
                        <td>{user.phone || "—"}</td>
                        <td>{user.guestCount}{user.childrenCount ? ` (${user.childrenCount} children)` : ""}</td>
                        <td><select className="admin-role-select" aria-label={`Role for ${user.name}`} value={userDrafts[user.id]?.role ?? user.role} disabled={busy || user.id === adminId} onChange={(event) => {
                          const role = event.target.value;
                          if (role === "admin" || role === "kitchenTeam" || role === "guest") setUserDrafts((current) => ({ ...current, [user.id]: { name: current[user.id]?.name ?? user.name, email: current[user.id]?.email ?? user.email, role } }));
                        }}><option value="guest">Guest</option><option value="kitchenTeam">Kitchen team</option><option value="admin">Admin</option></select></td>
                        <td><div className="admin-row-actions"><button type="button" className="admin-icon-button" aria-label={`Save ${user.name}`} disabled={busy} onClick={() => void saveUser(user)}><Save size={15} /></button><button type="button" className="admin-icon-button danger" aria-label={`Delete ${user.name}`} disabled={busy || user.id === adminId} onClick={() => void deleteUser(user)}><Trash2 size={15} /></button></div></td>
                      </tr>
                    ))}
                    {!users.length && <tr><td colSpan={5}>No accounts found.</td></tr>}
                  </tbody></table></div>
                </section>
              )}

              {activeTab === "bookings" && (
                <section className="admin-card">
                  <div className="admin-card-heading"><div><h2>All bookings</h2><p>Review guest plans and update their booking status.</p></div><span className="booking-total">{bookings.length} bookings</span></div>
                  <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>GUEST / DATE</th><th>PARTY</th><th>MEALS</th><th>BOOKING STATUS</th><th>DETAILS</th></tr></thead><tbody>
                    {bookings.map((booking) => (
                      <tr key={booking.id}>
                        <td><b>{booking.guest.name}</b><small>{booking.guest.email} · {formatDate(booking.date)}</small></td>
                        <td>{booking.guestCount} guests{booking.childrenCount ? ` · ${booking.childrenCount} children` : ""}</td>
                        <td>{booking.meals.map((meal) => meal.name || meal.type).join(", ") || "—"}</td>
                        <td><select className="admin-role-select" aria-label={`Booking status for ${booking.guest.name}`} disabled={busy} value={booking.status} onChange={(event) => {
                          const status = event.target.value;
                          if (bookingStatuses.includes(status as BookingStatus)) void updateBookingStatus(booking.id, status as BookingStatus);
                        }}>{bookingStatuses.map((status) => <option value={status} key={status}>{status}</option>)}</select></td>
                        <td><button type="button" className="admin-icon-button" aria-label={`View booking for ${booking.guest.name}`} onClick={() => setSelectedBooking(booking)}><Eye size={16} /></button></td>
                      </tr>
                    ))}
                    {!bookings.length && <tr><td colSpan={5}>No bookings found.</td></tr>}
                  </tbody></table></div>
                  {selectedBooking && (
                    <div className="admin-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedBooking(null); }}>
                      <section className="admin-booking-modal" role="dialog" aria-modal="true" aria-labelledby="admin-booking-title">
                        <button className="admin-modal-close" type="button" aria-label="Close booking details" onClick={() => setSelectedBooking(null)}><X size={18} /></button>
                        <div className="dashboard-eyebrow"><i /> BOOKING DETAILS</div>
                        <h2 id="admin-booking-title">{selectedBooking.guest.name}</h2>
                        <p className="admin-modal-subtitle">{selectedBooking.guest.email} · {formatDate(selectedBooking.date)}</p>
                        <p className="admin-modal-subtitle">{selectedBooking.hotel.name} · {selectedBooking.hotel.location}</p>
                        <div className="admin-booking-facts">
                          <span><b>Guests</b>{selectedBooking.guestCount} ({selectedBooking.childrenCount} children)</span>
                          <span><b>Drivers</b>{selectedBooking.driverCount}</span>
                          <span><b>Guides</b>{selectedBooking.guideCount}</span>
                          <span><b>Status</b>{selectedBooking.status}</span>
                        </div>
                        <div className="admin-booking-facts">
                          <span><b>Diet</b>{selectedBooking.isVegetarian ? "Vegetarian" : "No vegetarian preference"}</span>
                          <span><b>Allergies</b>{selectedBooking.hasAllergies ? `${selectedBooking.allergyCount} guest(s)` : "None reported"}</span>
                        </div>
                        <h3>Meals and selections</h3>
                        <div className="admin-booking-meals">
                          {selectedBooking.meals.map((meal, index) => (
                            <article key={`${meal.type}-${meal.time}-${index}`}>
                              <b>{meal.name || meal.type} · {meal.time}</b>
                              <span>Foods: {meal.foods.map((food) => food.name).join(", ") || "None"}</span>
                              {meal.drinks.length > 0 && <span>Drinks: {meal.drinks.map((drink) => drink.name).join(", ")}</span>}
                              {meal.desserts.length > 0 && <span>Desserts: {meal.desserts.map((food) => food.name).join(", ")}</span>}
                              {meal.hasIngredients && <span>Guest bringing: {meal.ingredients.map((ingredient) => ingredient.name).join(", ") || "Not specified"}</span>}
                            </article>
                          ))}
                        </div>
                        {selectedBooking.notes && <div className="admin-booking-notes"><b>Guest notes</b><p>{selectedBooking.notes}</p></div>}
                      </section>
                    </div>
                  )}
                </section>
              )}

              {activeTab === "catalog" && (
                <section className="admin-catalog-grid">
                  {([
                    { kind: "food" as const, title: "Foods", entries: foods, value: foodName, setValue: setFoodName, editId: editingFoodId, setEditId: setEditingFoodId },
                    { kind: "drink" as const, title: "Drinks", entries: drinks, value: drinkName, setValue: setDrinkName, editId: editingDrinkId, setEditId: setEditingDrinkId },
                    { kind: "ingredient" as const, title: "Ingredients", entries: ingredients, value: ingredientName, setValue: setIngredientName, editId: editingIngredientId, setEditId: setEditingIngredientId },
                  ]).map(({ kind, title, entries, value, setValue, editId, setEditId }) => (
                    <section className="admin-card admin-catalog-card" key={kind}>
                      <div className="admin-card-heading"><div><h2>{title}</h2><p>Add, rename or remove entries in the shared catalog.</p></div><span className="booking-total">{entries.length}</span></div>
                      <form className="admin-catalog-form" onSubmit={(event) => { event.preventDefault(); void saveCatalogEntry(kind, value, editId); }}>
                        <label htmlFor={`${kind}-catalog-name`}>{editId ? `Rename ${kind}` : `Add ${kind}`}</label>
                        <div><input id={`${kind}-catalog-name`} required maxLength={100} value={value} onChange={(event) => setValue(event.target.value)} placeholder={kind === "food" ? "e.g. String hoppers" : kind === "drink" ? "e.g. Ceylon tea" : "e.g. Coconut milk"} /><button type="submit" className="admin-primary-button" disabled={busy}><Save size={14} />{editId ? "Update" : "Add"}</button></div>
                        {editId && <button type="button" className="admin-inline-cancel" onClick={() => { setEditId(""); setValue(""); }}>Cancel rename</button>}
                      </form>
                      <div className="admin-catalog-list">
                        {entries.map((entry) => (
                          <div className="admin-catalog-row" key={entry.id}>
                            <span>{entry.name}</span>
                            <div><button className="admin-icon-button" type="button" aria-label={`Rename ${entry.name}`} onClick={() => { setEditId(entry.id); setValue(entry.name); }}><Pencil size={14} /></button><button className="admin-icon-button danger" type="button" aria-label={`Remove ${entry.name}`} disabled={busy} onClick={() => void deleteCatalogEntry(kind, entry)}><Trash2 size={14} /></button></div>
                          </div>
                        ))}
                        {!entries.length && <p className="admin-empty-state">No {title.toLowerCase()} added yet.</p>}
                      </div>
                    </section>
                  ))}
                </section>
              )}

              {activeTab === "hotels" && (
                <div className="admin-hotels-layout">
                  <form className="admin-card admin-hotel-form" onSubmit={saveHotel}>
                    <div className="admin-card-heading"><div><h2>{editingHotelId ? "Update hotel" : "Add a hotel"}</h2><p>Keep property details available for menu planning.</p></div>{editingHotelId && <button type="button" className="admin-icon-button" aria-label="Cancel hotel edit" onClick={() => { setEditingHotelId(""); setHotelForm(blankHotelForm); }}><X size={16} /></button>}</div>
                    <label>Hotel name<input required maxLength={100} value={hotelForm.name} onChange={(event) => setHotelForm((form) => ({ ...form, name: event.target.value }))} placeholder="e.g. Villa Serene" /></label>
                    <label>Location<input required maxLength={150} value={hotelForm.location} onChange={(event) => setHotelForm((form) => ({ ...form, location: event.target.value }))} placeholder="City, province" /></label>
                    <label>Description <small>Optional</small><textarea rows={3} maxLength={500} value={hotelForm.description} onChange={(event) => setHotelForm((form) => ({ ...form, description: event.target.value }))} placeholder="A short description of the property..." /></label>
                    <label>Contact person <small>Optional</small><input maxLength={100} value={hotelForm.contactName} onChange={(event) => setHotelForm((form) => ({ ...form, contactName: event.target.value }))} placeholder="Hotel contact name" /></label>
                    <div className="admin-form-row">
                      <label>Contact phone<input type="tel" maxLength={24} value={hotelForm.phone} onChange={(event) => setHotelForm((form) => ({ ...form, phone: event.target.value }))} placeholder="+94..." /></label>
                      <label>Contact email<input type="email" maxLength={254} value={hotelForm.email} onChange={(event) => setHotelForm((form) => ({ ...form, email: event.target.value }))} placeholder="hotel@example.com" /></label>
                    </div>
                    <div className="admin-form-actions">{editingHotelId && <button type="button" className="admin-secondary-button" onClick={() => { setEditingHotelId(""); setHotelForm(blankHotelForm); }}>Cancel</button>}<button type="submit" className="admin-primary-button" disabled={busy}><Save size={15} />{busy ? "Saving..." : editingHotelId ? "Update hotel" : "Save hotel"}</button></div>
                  </form>
                  <section className="admin-hotel-list">
                    <div className="admin-card-heading"><div><h2>Hotels</h2><p>{hotels.length} properties managed.</p></div></div>
                    {hotels.map((hotel) => (
                      <article className="admin-hotel-card" key={hotel.id}>
                        <div className="admin-menu-card-heading"><div><h3>{hotel.name}</h3><small>{hotel.location}</small></div><div className="admin-row-actions"><button type="button" className="admin-icon-button" aria-label={`Edit ${hotel.name}`} onClick={() => editHotel(hotel)}><Pencil size={15} /></button><button type="button" className="admin-icon-button danger" aria-label={`Delete ${hotel.name}`} disabled={busy} onClick={() => void deleteHotel(hotel)}><Trash2 size={15} /></button></div></div>
                        {hotel.description && <p>{hotel.description}</p>}
                        {(hotel.contactName || hotel.phone || hotel.email) && <small className="admin-hotel-contact">{[hotel.contactName, hotel.phone, hotel.email].filter(Boolean).join(" · ")}</small>}
                      </article>
                    ))}
                    {!hotels.length && <div className="admin-empty-state">No hotels added yet. Create one to use it in menus.</div>}
                  </section>
                </div>
              )}

              {activeTab === "menus" && (
                <div className="admin-menus-layout">
                  <form className="admin-card admin-menu-form" onSubmit={saveMenu}>
                    <div className="admin-card-heading"><div><h2>{editingMenuId ? "Update menu" : "Create a menu"}</h2><p>Add recipe names under a hotel's meal type.</p></div>{editingMenuId && <button type="button" className="admin-icon-button" aria-label="Cancel editing" onClick={resetMenuForm}><X size={16} /></button>}</div>
                    <label>Hotel or property<select required value={menuForm.hotelName} onChange={(event) => setMenuForm((form) => ({ ...form, hotelName: event.target.value }))}><option value="">Select a managed hotel</option>{hotels.map((hotel) => <option value={hotel.name} key={hotel.id}>{hotel.name} · {hotel.location}</option>)}</select>{!hotels.length && <small>Add a hotel in Hotel management before creating a menu.</small>}</label>
                    <label>Meal type<select value={menuForm.mealType} onChange={(event) => setMenuForm((form) => ({ ...form, mealType: event.target.value as MenuMealType }))}>{mealTypes.map((meal) => <option key={meal}>{meal}</option>)}</select></label>
                    {([
                      { category: "foods" as const, label: "Foods", input: menuFoodInput, setInput: setMenuFoodInput, placeholder: "e.g. Coconut chicken curry" },
                      { category: "drinks" as const, label: "Drinks", input: menuDrinkInput, setInput: setMenuDrinkInput, placeholder: "e.g. Fresh lime juice" },
                      { category: "desserts" as const, label: "Desserts", input: menuDessertInput, setInput: setMenuDessertInput, placeholder: "e.g. Watalappan" },
                    ]).map(({ category, label, input, setInput, placeholder }) => (
                      <div className="admin-recipe-editor" key={category}>
                        <label htmlFor={`menu-${category}-name`}>{label}</label>
                        <div className="admin-recipe-entry">
                          <input
                            id={`menu-${category}-name`}
                            maxLength={100}
                            value={input}
                            onChange={(event) => setInput(event.target.value)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter") {
                                event.preventDefault();
                                addMenuRecipe(category, input, setInput);
                              }
                            }}
                            placeholder={placeholder}
                          />
                          <button type="button" className="admin-secondary-button" onClick={() => addMenuRecipe(category, input, setInput)}>Add {label.toLowerCase()}</button>
                        </div>
                        <div className="admin-recipe-name-list">
                          {menuForm[category].map((name, index) => (
                            <span key={`${name}-${index}`}>{name}<button type="button" aria-label={`Remove ${name}`} onClick={() => setMenuForm((form) => ({ ...form, [category]: form[category].filter((_, itemIndex) => itemIndex !== index) }))}><X size={13} /></button></span>
                          ))}
                          {!menuForm[category].length && <small>Add one or more {label.toLowerCase()} using the Add button.</small>}
                        </div>
                      </div>
                    ))}
                    <label>Menu description <small>Optional</small><textarea rows={2} maxLength={500} value={menuForm.description} onChange={(event) => setMenuForm((form) => ({ ...form, description: event.target.value }))} placeholder="Short description of this dish..." /></label>
                    <div className="admin-form-actions">{editingMenuId && <button type="button" className="admin-secondary-button" onClick={resetMenuForm}>Cancel</button>}<button className="admin-primary-button" disabled={busy}><Save size={15} />{busy ? "Saving..." : editingMenuId ? "Update menu" : "Save menu"}</button></div>
                  </form>
                  <section className="admin-menu-list">
                    <div className="admin-card-heading"><div><h2>Saved menus</h2><p>{menus.length} hotel meal types managed.</p></div></div>
                    {menus.map((menu) => (
                      <article className="admin-menu-card" key={menu.id}>
                        <div className="admin-menu-card-heading"><div><span className="admin-menu-meal">{menu.hotelName}</span><h3>{menu.mealType}</h3></div><div className="admin-row-actions"><button className="admin-icon-button" type="button" aria-label={`Edit ${menu.mealType} at ${menu.hotelName}`} onClick={() => editMenu(menu)}><Pencil size={15} /></button><button className="admin-icon-button danger" type="button" aria-label={`Delete ${menu.mealType} at ${menu.hotelName}`} disabled={busy} onClick={() => void deleteMenu(menu)}><Trash2 size={15} /></button></div></div>
                        {!!menu.foods.length && <><b className="admin-menu-category-label">Foods</b><ul className="admin-menu-recipe-list">{menu.foods.map((name, index) => <li key={`${name}-${index}`}>{name}</li>)}</ul></>}
                        {!!menu.drinks.length && <><b className="admin-menu-category-label">Drinks</b><ul className="admin-menu-recipe-list">{menu.drinks.map((name, index) => <li key={`${name}-${index}`}>{name}</li>)}</ul></>}
                        {!!menu.desserts.length && <><b className="admin-menu-category-label">Desserts</b><ul className="admin-menu-recipe-list">{menu.desserts.map((name, index) => <li key={`${name}-${index}`}>{name}</li>)}</ul></>}
                        {menu.description && <p>{menu.description}</p>}
                      </article>
                    ))}
                    {!menus.length && <div className="admin-empty-state">No menus yet. Create a hotel meal type to get started.</div>}
                  </section>
                </div>
              )}

              {activeTab === "feedback" && (
                <section className="admin-feedback-grid" aria-label="Guest feedback">
                  {feedback.map((entry) => (
                    <article className="admin-card admin-feedback-card" key={entry.id}>
                      <div className="admin-feedback-heading">
                        <div className="admin-feedback-avatar">{entry.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</div>
                        <div><h2>{entry.name}</h2><p>{entry.email}</p></div>
                        <button
                          type="button"
                          className={`admin-feedback-like${entry.liked ? " is-liked" : ""}`}
                          aria-pressed={entry.liked}
                          disabled={busy}
                          onClick={() => void toggleFeedbackLike(entry)}
                        >
                          <ThumbsUp size={15} /> {entry.liked ? "Liked" : "Like"}
                        </button>
                      </div>
                      <blockquote className="admin-feedback-quote">{entry.feedback}</blockquote>
                      <form className="admin-feedback-reply" onSubmit={(event) => { event.preventDefault(); void saveFeedbackReply(entry); }}>
                        <label htmlFor={`feedback-reply-${entry.id}`}>Reply to guest</label>
                        <textarea
                          id={`feedback-reply-${entry.id}`}
                          rows={3}
                          maxLength={1000}
                          required
                          value={feedbackDrafts[entry.id] ?? entry.reply}
                          onChange={(event) => setFeedbackDrafts((current) => ({ ...current, [entry.id]: event.target.value }))}
                          placeholder="Write a thoughtful response..."
                        />
                        <button className="admin-primary-button" type="submit" disabled={busy}>
                          <Send size={14} /> {busy ? "Saving..." : entry.reply ? "Update reply" : "Send reply"}
                        </button>
                      </form>
                    </article>
                  ))}
                  {!feedback.length && <div className="admin-empty-state"><MessageSquare size={24} /><b>No guest feedback yet</b><span>Guest comments from their profile will appear here.</span></div>}
                </section>
              )}

              {activeTab === "kitchen" && (
                <div className="admin-kitchen-workspace">
                  <section className="admin-card admin-booking-meal-queue">
                    <div className="admin-card-heading"><div><h2>Bookings and selected meals</h2><p>Review every booking and plan kitchen supplies one meal at a time.</p></div><span className="booking-total">{bookings.length} bookings</span></div>
                    <div className="admin-booking-meal-list">
                      {bookings.map((booking) => (
                        <article className="admin-booking-meal-booking" key={booking.id}>
                          <div className="admin-booking-meal-heading">
                            <div><b>{booking.guest.name}</b><small>{booking.hotel.name} · {booking.hotel.location} · {formatDate(booking.date)} · {booking.guestCount} guests</small></div>
                            <span className={`admin-status ${booking.status}`}>{booking.status}</span>
                          </div>
                          {booking.meals.map((meal, index) => {
                            const existingTask = tasks.find((task) => task.booking.id === booking.id && task.mealIndex === index && task.status !== "cancelled");
                            return <div className="admin-booking-meal-item" key={`${meal.type}-${meal.time}-${index}`}>
                              <div><b>{meal.name || meal.type} · {meal.time}</b><small>Foods: {meal.foods.map((food) => food.name).join(", ") || "None"}</small><small>Drinks: {meal.drinks.map((drink) => drink.name).join(", ") || "None"}</small><small>Desserts: {meal.desserts.map((food) => food.name).join(", ") || "None"}</small><small>Guest brings: {meal.ingredients.map((item) => item.name).join(", ") || "None"}</small><small>{booking.isVegetarian ? "Vegetarian preference" : "No vegetarian preference"} · {booking.hasAllergies ? `${booking.allergyCount} guest(s) with allergies` : "No reported allergies"}</small></div>
                              {existingTask
                                ? <span className={`admin-status ${existingTask.status}`}>Kitchen: {existingTask.status}</span>
                                : <button type="button" className="admin-secondary-button" disabled={booking.status === "cancelled"} onClick={() => {
                                  setTaskForm((form) => ({ ...form, bookingId: booking.id, mealIndex: String(index) }));
                                  setPlannedSupplies([]);
                                  setIngredientSearch("");
                                }}>Plan supplies</button>}
                            </div>;
                          })}
                          {!booking.meals.length && <small className="admin-form-hint">No meals were selected for this booking.</small>}
                        </article>
                      ))}
                      {!bookings.length && <div className="admin-empty-state">No bookings are available for kitchen planning.</div>}
                    </div>
                  </section>
                  <div className="admin-kitchen-layout">
                  <form className="admin-card admin-task-form" onSubmit={dispatchKitchenTask}>
                    <div className="admin-card-heading"><div><h2>Plan a booking meal</h2><p>Review guest selections, add required supplies, and send the meal to kitchen.</p></div></div>
                    <label>Kitchen team member<select required value={taskForm.assignedTo} onChange={(event) => setTaskForm((form) => ({ ...form, assignedTo: event.target.value }))}><option value="">Select a kitchen team member</option>{kitchenUsers.map((user) => <option value={user.id} key={user.id}>{user.name} · {user.email}</option>)}</select></label>
                    <label>Booking<select required value={taskForm.bookingId} onChange={(event) => setTaskForm((form) => ({ ...form, bookingId: event.target.value, mealIndex: "" }))}><option value="">Select a booking</option>{bookings.filter((booking) => booking.status !== "cancelled").map((booking) => <option value={booking.id} key={booking.id}>{booking.guest.name} · {formatDate(booking.date)} · {booking.hotel.name}</option>)}</select></label>
                    <label>Meal<select required value={taskForm.mealIndex} onChange={(event) => setTaskForm((form) => ({ ...form, mealIndex: event.target.value }))}><option value="">Select a booking meal</option>{(bookings.find((booking) => booking.id === taskForm.bookingId)?.meals || []).map((meal, index) => <option value={String(index)} key={`${meal.type}-${meal.time}-${index}`}>{meal.name || meal.type} · {meal.time}</option>)}</select></label>
                    {(() => {
                      const booking = bookings.find((item) => item.id === taskForm.bookingId);
                      const meal = booking?.meals[Number(taskForm.mealIndex)];
                      if (!booking || !meal) return null;
                      return <div className="admin-ingredient-preview">
                        <b>{booking.hotel.name} · {booking.guestCount} guests</b>
                        <span>Foods: {meal.foods.map((food) => food.name).join(", ") || "None"}</span>
                        <span>Drinks: {meal.drinks.map((drink) => drink.name).join(", ") || "None"}</span>
                        <span>Desserts: {meal.desserts.map((food) => food.name).join(", ") || "None"}</span>
                        <span>Guest bringing: {meal.ingredients.map((ingredient) => ingredient.name).join(", ") || "None"}</span>
                        <span>{booking.isVegetarian ? "Vegetarian preference" : "No vegetarian preference"} · {booking.hasAllergies ? `${booking.allergyCount} guest(s) with allergies` : "No reported allergies"}</span>
                        {booking.notes && <span>Guest notes: {booking.notes}</span>}
                      </div>;
                    })()}
                    <label>Recipe name<input required maxLength={100} value={taskForm.recipeName} onChange={(event) => setTaskForm((form) => ({ ...form, recipeName: event.target.value }))} placeholder="e.g. Coconut chicken curry" /></label>
                    <label>Recipe instructions<textarea rows={4} maxLength={5000} value={taskForm.instructions} onChange={(event) => setTaskForm((form) => ({ ...form, instructions: event.target.value }))} placeholder="Preparation steps for the kitchen team..." /></label>
                    <label>Search ingredients<input value={ingredientSearch} onChange={(event) => setIngredientSearch(event.target.value)} placeholder="Find or add an ingredient..." /></label>
                    {ingredientSearch.trim() && <div className="admin-ingredient-search-results">
                      {ingredients.filter((entry) => entry.name.toLowerCase().includes(ingredientSearch.trim().toLowerCase())).map((entry) => (
                        <button type="button" key={entry.id} onClick={() => addPlannedSupply(entry)} disabled={plannedSupplies.some((item) => item.id === entry.id)}>{entry.name}{plannedSupplies.some((item) => item.id === entry.id) ? " · added" : " · add"}</button>
                      ))}
                      {!ingredients.some((entry) => entry.name.toLowerCase() === ingredientSearch.trim().toLowerCase()) && <button type="button" onClick={() => addPlannedSupply(null, ingredientSearch)}>Add “{ingredientSearch.trim()}” to ingredient catalog and plan</button>}
                    </div>}
                    <div className="admin-planned-supplies">
                      <b>Kitchen supply quantities</b>
                      {!plannedSupplies.length && <small>Add ingredients the kitchen team should bring. Quantity and unit are optional; guest-provided items cannot be requested twice.</small>}
                      {plannedSupplies.map((supply, index) => (
                        <div className="admin-planned-supply-row" key={`${supply.id}-${supply.name}`}>
                          <span>{supply.name}</span>
                          <input aria-label={`${supply.name} quantity (optional)`} type="number" min="0.001" step="any" placeholder="Qty" value={supply.quantity} onChange={(event) => setPlannedSupplies((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, quantity: event.target.value } : item))} />
                          <input aria-label={`${supply.name} unit (required when quantity is set)`} maxLength={20} placeholder="Unit" required={Boolean(supply.quantity)} value={supply.unit} onChange={(event) => setPlannedSupplies((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, unit: event.target.value } : item))} />
                          <button type="button" className="admin-icon-button danger" aria-label={`Remove ${supply.name}`} onClick={() => setPlannedSupplies((current) => current.filter((_, itemIndex) => itemIndex !== index))}><Trash2 size={14} /></button>
                        </div>
                      ))}
                    </div>
                    <label>Kitchen notes <small>Optional</small><textarea rows={3} maxLength={1000} value={taskForm.notes} onChange={(event) => setTaskForm((form) => ({ ...form, notes: event.target.value }))} placeholder="Add timing, preparation or delivery notes..." /></label>
                    <button className="admin-primary-button" disabled={busy || !kitchenUsers.length || !taskForm.bookingId || !taskForm.mealIndex}><Send size={15} />{busy ? "Sending..." : "Send meal and supplies"}</button>
                    {!kitchenUsers.length && <small className="admin-form-hint">Add a user with the Kitchen team role before assigning work.</small>}
                  </form>
                  <section className="admin-task-list">
                    <div className="admin-card-heading"><div><h2>Kitchen task history</h2><p>Per-meal recipes and ingredient supply plans sent to your team.</p></div></div>
                    {tasks.map((task) => (
                      <article className="admin-task-card" key={task.id}>
                        {editingKitchenTaskId === task.id && kitchenTaskDraft ? (
                          <form className="admin-task-edit-form" onSubmit={(event) => void saveKitchenTask(task, event)}>
                            <div className="admin-task-heading"><div><span className={`admin-status ${task.status}`}>{task.status}</span><h3>Edit kitchen task</h3><small>{task.hotelName} · {task.mealType}</small></div><ChefHat size={19} /></div>
                            <label>Kitchen team member<select required value={kitchenTaskDraft.assignedTo} onChange={(event) => setKitchenTaskDraft((draft) => draft ? { ...draft, assignedTo: event.target.value } : draft)}><option value="">Select a kitchen team member</option>{kitchenUsers.map((user) => <option value={user.id} key={user.id}>{user.name} · {user.email}</option>)}</select></label>
                            <label>Recipe name<input required maxLength={100} value={kitchenTaskDraft.recipeName} onChange={(event) => setKitchenTaskDraft((draft) => draft ? { ...draft, recipeName: event.target.value } : draft)} /></label>
                            <label>Recipe instructions<textarea rows={3} maxLength={5000} value={kitchenTaskDraft.instructions} onChange={(event) => setKitchenTaskDraft((draft) => draft ? { ...draft, instructions: event.target.value } : draft)} /></label>
                            <b>Supplies · quantity and unit optional</b>
                            {!task.supplies.length && task.ingredients.length > 0 && <small className="admin-form-hint">Legacy recipe ingredients: {task.ingredients.join(", ")}</small>}
                            {kitchenTaskDraft.supplies.map((supply, index) => (
                              <div className="admin-planned-supply-row" key={supply.id}>
                                <span>{supply.name}</span>
                                <input aria-label={`${supply.name} quantity (optional)`} type="number" min="0.001" step="any" placeholder="Qty" value={supply.quantity} onChange={(event) => setKitchenTaskDraft((draft) => draft ? { ...draft, supplies: draft.supplies.map((item, itemIndex) => itemIndex === index ? { ...item, quantity: event.target.value } : item) } : draft)} />
                                <input aria-label={`${supply.name} unit (required when quantity is set)`} maxLength={20} placeholder="Unit" required={Boolean(supply.quantity)} value={supply.unit} onChange={(event) => setKitchenTaskDraft((draft) => draft ? { ...draft, supplies: draft.supplies.map((item, itemIndex) => itemIndex === index ? { ...item, unit: event.target.value } : item) } : draft)} />
                                <button type="button" className="admin-icon-button danger" aria-label={`Remove ${supply.name}`} onClick={() => setKitchenTaskDraft((draft) => draft ? { ...draft, supplies: draft.supplies.filter((item) => item.id !== supply.id) } : draft)}><Trash2 size={14} /></button>
                              </div>
                            ))}
                            {!kitchenTaskDraft.supplies.length && <small className="admin-form-hint">No kitchen supplies on this task.</small>}
                            <label>Admin notes<textarea rows={2} maxLength={1000} value={kitchenTaskDraft.notes} onChange={(event) => setKitchenTaskDraft((draft) => draft ? { ...draft, notes: event.target.value } : draft)} /></label>
                            <div className="admin-task-history-actions">
                              <button type="submit" className="admin-primary-button" disabled={busy}>Save changes</button>
                              <button type="button" className="admin-secondary-button" disabled={busy} onClick={() => { setEditingKitchenTaskId(""); setKitchenTaskDraft(null); }}>Cancel</button>
                            </div>
                            <small className="admin-form-hint">Saving resets the received checklist and costing so the kitchen team can review the new plan.</small>
                          </form>
                        ) : (
                          <>
                            <div className="admin-task-heading"><div><span className={`admin-status ${task.status}`}>{task.status}</span><h3>{task.recipeName}</h3><small>{task.hotelName} · {task.mealType}</small></div><ChefHat size={19} /></div>
                            <div className="admin-task-meta"><span><b>Assigned to</b>{task.assignedTo.name}</span><span><b>Booking</b>{formatDate(task.booking.date)} · {task.booking.guestCount} guests</span></div>
                            <p><b>Supplies:</b> {task.supplies.length ? task.supplies.map((item) => item.quantity === null ? item.name : `${item.name} ${item.quantity} ${item.unit}`).join(", ") : task.ingredients.join(", ") || "None"}</p>
                            {task.supplies.some((item) => item.received) && <p><b>Received amounts:</b> {task.supplies.filter((item) => item.received).map((item) => `${item.name}${item.actualQuantity === null ? "" : ` · ${item.actualQuantity} ${item.unit}`}${item.actualPrice === null ? "" : ` · price ${item.actualPrice}`}`).join(", ")}</p>}
                            {task.foods.length > 0 && <p><b>Foods:</b> {task.foods.map((food) => food.name).join(", ")}</p>}
                            {task.drinks.length > 0 && <p><b>Drinks:</b> {task.drinks.map((drink) => drink.name).join(", ")}</p>}
                            {task.desserts.length > 0 && <p><b>Desserts:</b> {task.desserts.map((food) => food.name).join(", ")}</p>}
                            {task.guestIngredients.length > 0 && <p><b>Guest brings:</b> {task.guestIngredients.map((item) => item.name).join(", ")}</p>}
                            {task.notes && <small className="admin-task-note">Admin notes: {task.notes}</small>}
                            {task.kitchenNotes && <small className="admin-task-note">Kitchen notes: {task.kitchenNotes}</small>}
                            <div className="admin-task-history-actions">
                              {task.status !== "ready" && task.status !== "cancelled" && task.costingStatus !== "confirmed" && <button type="button" className="admin-secondary-button" disabled={busy} onClick={() => editKitchenTask(task)}><Pencil size={14} />Edit task</button>}
                              <button type="button" className="admin-secondary-button danger" disabled={busy} onClick={() => void deleteKitchenTask(task)}><Trash2 size={14} />Delete task</button>
                            </div>
                          </>
                        )}
                      </article>
                    ))}
                    {!tasks.length && <div className="admin-empty-state">No kitchen tasks yet. Send a recipe to start coordination.</div>}
                  </section>
                  </div>
                </div>
              )}
              {activeTab === "costing" && (
                <div className="admin-costing-workspace">
                  <section className="admin-card">
                    <div className="admin-card-heading"><div><h2>Kitchen costing</h2><p>View kitchen-submitted task details and compare the submitted total with an itemized admin cost.</p></div></div>
                    <div className="admin-costing-filters">
                      <label>Search guest<input value={costingGuestSearch} onChange={(event) => setCostingGuestSearch(event.target.value)} placeholder="Search by guest name or email" /></label>
                      <label>Meal type<select value={costingMealFilter} onChange={(event) => setCostingMealFilter(event.target.value)}><option value="">All meal types</option>{costingMealOptions.map((mealType) => <option value={mealType} key={mealType}>{mealType}</option>)}</select></label>
                      <label>Hotel<select value={costingHotelFilter} onChange={(event) => setCostingHotelFilter(event.target.value)}><option value="">All hotels</option>{costingHotels.map((hotel) => <option value={hotel} key={hotel}>{hotel}</option>)}</select></label>
                    </div>
                    <div className="admin-task-list admin-costing-task-list">
                      {filteredCostingTasks.map((task) => {
                        const guest = bookings.find((booking) => booking.id === task.booking.id)?.guest;
                        return (
                          <article className="admin-task-card" key={task.id}>
                            <div className="admin-task-heading"><div><span className={`admin-status ${task.costingStatus}`}>{task.costingStatus}</span><h3>{task.recipeName}</h3><small>{task.hotelName} · {task.mealType}</small></div><ChefHat size={19} /></div>
                            <div className="admin-task-meta"><span><b>Guest</b>{guest?.name || "Guest"} · {guest?.email || "—"}</span><span><b>Booking</b>{formatDate(task.booking.date)} · {task.booking.guestCount} guests</span><span><b>Kitchen submitted total</b>{task.actualTotalPrice ?? "—"}</span></div>
                            <div className="admin-task-history-actions">
                              <button type="button" className="admin-secondary-button" onClick={() => openCostingTask(task)}><Eye size={14} />View details & cost</button>
                              {task.costingStatus === "submitted" && <button type="button" className="admin-primary-button" disabled={busy} onClick={() => void confirmKitchenCost(task)}><CheckCircle2 size={15} />Confirm kitchen total</button>}
                            </div>
                          </article>
                        );
                      })}
                      {!filteredCostingTasks.length && <div className="admin-empty-state">No submitted kitchen tasks match these filters.</div>}
                    </div>
                    {!!filteredCostingTasks.length && <label className="admin-costing-task-select">Choose a booking meal<select value={selectedCostingTaskId} onChange={(event) => {
                      const task = costingTasks.find((item) => item.id === event.target.value);
                      if (task) openCostingTask(task);
                      else {
                        setSelectedCostingTaskId("");
                        setCostingDraft(null);
                      }
                    }}><option value="">Select a submitted task</option>{filteredCostingTasks.map((task) => {
                      const guest = bookings.find((booking) => booking.id === task.booking.id)?.guest;
                      return <option value={task.id} key={task.id}>{task.mealType} · {guest?.name || "Guest"} · {task.hotelName} · {formatDate(task.booking.date)}</option>;
                    })}</select></label>}
                  </section>

                  {selectedCostingTask && costingDraft && (() => {
                    const task = selectedCostingTask;
                    const guest = bookings.find((booking) => booking.id === task.booking.id);
                    const totals = costingTotals(costingDraft);
                    const variance = task.actualTotalPrice === null ? null : totals.itemizedTotal - task.actualTotalPrice;
                    const comparison = variance === null ? "Waiting for kitchen total" : Math.abs(variance) < 0.01 ? "Totals match" : "Totals differ";
                    const hotelOptions = [...new Set([...hotels.map((hotel) => hotel.name), task.hotelName])];
                    return (
                      <section className="admin-card admin-costing-detail">
                        <div className="admin-card-heading"><div><h2>Kitchen task details</h2><p>{guest?.guest.name || "Guest"} · {task.mealType} · {formatDate(task.booking.date)}</p></div><span className={`admin-status ${task.costingStatus}`}>{task.costingStatus}</span></div>
                        <div className="admin-costing-detail-grid">
                          <div><b>Hotel</b><span>{task.hotelName}</span></div>
                          <div><b>Guest</b><span>{guest?.guest.name || "Guest"} · {guest?.guest.email || "—"}</span></div>
                          <div><b>Kitchen member</b><span>{task.assignedTo.name}</span></div>
                          <div><b>Recipe</b><span>{task.recipeName}</span></div>
                          <div><b>Foods</b><span>{task.foods.map((item) => item.name).join(", ") || "None"}</span></div>
                          <div><b>Drinks</b><span>{task.drinks.map((item) => item.name).join(", ") || "None"}</span></div>
                          <div><b>Desserts</b><span>{task.desserts.map((item) => item.name).join(", ") || "None"}</span></div>
                        </div>
                        <div className="admin-costing-submission">
                          <b>Kitchen ingredient checklist</b>
                          {task.supplies.length ? task.supplies.map((item) => (
                            <span key={item.id}>{item.received ? "✔️" : "❌"} {item.name}{item.actualQuantity === null ? "" : ` · ${item.actualQuantity} ${item.unit}`}{item.actualPrice === null ? "" : ` · item price ${item.actualPrice}`}</span>
                          )) : <span>{task.ingredients.join(", ") || "No ingredient checklist"}</span>}
                          <span><b>Kitchen-submitted total:</b> {task.actualTotalPrice ?? "—"}</span>
                          {task.kitchenNotes && <span><b>Kitchen note:</b> {task.kitchenNotes}</span>}
                        </div>

                        <form className="admin-costing-form" onSubmit={(event) => void saveCostBreakdown(task, event)}>
                          <div className="admin-card-heading"><div><h3>Admin itemized cost</h3><p>Enter unit prices for ingredients. Other expense amounts are line totals.</p></div></div>
                          <label>Hotel<select required value={costingDraft.hotelName} onChange={(event) => setCostingDraft((draft) => draft ? { ...draft, hotelName: event.target.value } : draft)}><option value="">Select a hotel</option>{hotelOptions.map((hotel) => <option value={hotel} key={hotel}>{hotel}</option>)}</select></label>
                          <div className="admin-costing-entry-heading"><b>Ingredients</b><button type="button" className="admin-secondary-button" onClick={() => setCostingDraft((draft) => draft ? { ...draft, ingredients: [...draft.ingredients, { name: "", quantity: "", unit: "", unitPrice: "" }] } : draft)}><Plus size={14} />Add ingredient</button></div>
                          {costingDraft.ingredients.map((item, index) => (
                            <div className="admin-costing-ingredient-row" key={`cost-ingredient-${index}`}>
                              <input aria-label="Ingredient name" required maxLength={100} placeholder="Ingredient name" value={item.name} onChange={(event) => setCostingDraft((draft) => draft ? { ...draft, ingredients: draft.ingredients.map((entry, itemIndex) => itemIndex === index ? { ...entry, name: event.target.value } : entry) } : draft)} />
                              <input aria-label="Ingredient quantity" required type="number" min="0.001" max="1000000" step="any" placeholder="Quantity" value={item.quantity} onChange={(event) => setCostingDraft((draft) => draft ? { ...draft, ingredients: draft.ingredients.map((entry, itemIndex) => itemIndex === index ? { ...entry, quantity: event.target.value } : entry) } : draft)} />
                              <input aria-label="Ingredient unit" maxLength={20} placeholder="Unit" value={item.unit} onChange={(event) => setCostingDraft((draft) => draft ? { ...draft, ingredients: draft.ingredients.map((entry, itemIndex) => itemIndex === index ? { ...entry, unit: event.target.value } : entry) } : draft)} />
                              <input aria-label="Ingredient unit price" required type="number" min="0" max="100000000" step="any" placeholder="Unit price" value={item.unitPrice} onChange={(event) => setCostingDraft((draft) => draft ? { ...draft, ingredients: draft.ingredients.map((entry, itemIndex) => itemIndex === index ? { ...entry, unitPrice: event.target.value } : entry) } : draft)} />
                              <span className="admin-costing-line-total">{((Number(item.quantity) || 0) * (Number(item.unitPrice) || 0)).toFixed(2)}</span>
                              <button type="button" className="admin-icon-button danger" aria-label="Remove ingredient" onClick={() => setCostingDraft((draft) => draft ? { ...draft, ingredients: draft.ingredients.filter((_, itemIndex) => itemIndex !== index) } : draft)}><Trash2 size={14} /></button>
                            </div>
                          ))}
                          {!costingDraft.ingredients.length && <small className="admin-form-hint">Add the ingredients included in the admin cost.</small>}

                          <div className="admin-costing-entry-heading"><b>Other hotel expenses</b><button type="button" className="admin-secondary-button" onClick={() => setCostingDraft((draft) => draft ? { ...draft, otherExpenses: [...draft.otherExpenses, { name: "", quantity: "", amount: "" }] } : draft)}><Plus size={14} />Add expense</button></div>
                          {costingDraft.otherExpenses.map((item, index) => (
                            <div className="admin-costing-expense-row" key={`cost-expense-${index}`}>
                              <input aria-label="Other expense name" required maxLength={100} placeholder="Expense name" value={item.name} onChange={(event) => setCostingDraft((draft) => draft ? { ...draft, otherExpenses: draft.otherExpenses.map((entry, itemIndex) => itemIndex === index ? { ...entry, name: event.target.value } : entry) } : draft)} />
                              <input aria-label="Other expense quantity (optional)" type="number" min="0.001" max="1000000" step="any" placeholder="Quantity (optional)" value={item.quantity} onChange={(event) => setCostingDraft((draft) => draft ? { ...draft, otherExpenses: draft.otherExpenses.map((entry, itemIndex) => itemIndex === index ? { ...entry, quantity: event.target.value } : entry) } : draft)} />
                              <input aria-label="Other expense amount" required type="number" min="0" max="100000000" step="any" placeholder="Amount" value={item.amount} onChange={(event) => setCostingDraft((draft) => draft ? { ...draft, otherExpenses: draft.otherExpenses.map((entry, itemIndex) => itemIndex === index ? { ...entry, amount: event.target.value } : entry) } : draft)} />
                              <button type="button" className="admin-icon-button danger" aria-label="Remove other expense" onClick={() => setCostingDraft((draft) => draft ? { ...draft, otherExpenses: draft.otherExpenses.filter((_, itemIndex) => itemIndex !== index) } : draft)}><Trash2 size={14} /></button>
                            </div>
                          ))}
                          {!costingDraft.otherExpenses.length && <small className="admin-form-hint">Add any additional expenses for this booking at the selected hotel.</small>}

                          <div className="admin-costing-summary">
                            <span>Ingredient total <b>{totals.ingredientTotal.toFixed(2)}</b></span>
                            <span>Other expenses <b>{totals.otherTotal.toFixed(2)}</b></span>
                            <span>Admin itemized total <b>{totals.itemizedTotal.toFixed(2)}</b></span>
                            <span>Kitchen submitted total <b>{task.actualTotalPrice?.toFixed(2) ?? "—"}</b></span>
                            <strong className={variance === null ? "" : Math.abs(variance) < 0.01 ? "matched" : "mismatch"}>
                              {comparison}{variance === null ? "" : ` · difference ${variance > 0 ? "+" : ""}${variance.toFixed(2)}`}
                            </strong>
                          </div>
                          <div className="admin-task-history-actions costing-screen-controls">
                            <button type="submit" className="admin-primary-button" disabled={busy}><Save size={14} />{busy ? "Saving..." : "Save cost breakdown"}</button>
                            <button type="button" className="admin-secondary-button" onClick={() => window.print()}><Printer size={14} />Print / save PDF</button>
                            <button type="button" className="admin-secondary-button" onClick={() => downloadCostingExcel(task, costingDraft)}><Download size={14} />Download Excel CSV</button>
                          </div>
                        </form>

                        <div className="costing-print-sheet">
                          <h1>MenuPilot cost comparison</h1>
                          <p>{costingDraft.hotelName} · {guest?.guest.name || "Guest"} · {task.mealType} · {formatDate(task.booking.date)}</p>
                          <p>Recipe: {task.recipeName}</p>
                          <table><thead><tr><th>Ingredient</th><th>Quantity</th><th>Unit price</th><th>Total</th></tr></thead><tbody>
                            {costingDraft.ingredients.map((item, index) => <tr key={`print-ingredient-${index}`}><td>{item.name}</td><td>{item.quantity} {item.unit}</td><td>{item.unitPrice}</td><td>{((Number(item.quantity) || 0) * (Number(item.unitPrice) || 0)).toFixed(2)}</td></tr>)}
                          </tbody></table>
                          <table><thead><tr><th>Other expense</th><th>Quantity</th><th>Amount</th></tr></thead><tbody>
                            {costingDraft.otherExpenses.map((item, index) => <tr key={`print-expense-${index}`}><td>{item.name}</td><td>{item.quantity || "—"}</td><td>{item.amount}</td></tr>)}
                          </tbody></table>
                          <p>Kitchen submitted total: {task.actualTotalPrice?.toFixed(2) ?? "—"}</p>
                          <p>Admin itemized total: {totals.itemizedTotal.toFixed(2)}</p>
                          <h2>{comparison}{variance === null ? "" : ` · difference ${variance > 0 ? "+" : ""}${variance.toFixed(2)}`}</h2>
                        </div>
                      </section>
                    );
                  })()}
                  {!costingTasks.length && <div className="admin-empty-state">Kitchen team submissions will appear here when they submit their task costs.</div>}
                </div>
              )}
            </>
          )}
          <footer className="dashboard-footer"><span>MenuPilot Admin Console</span><span>Manage with care</span></footer>
        </div>
      </section>
    </main>
  );
}
