"use client";

import { useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";

type CalendarBooking = {
  id: string;
  date: string;
  status?: string;
  hotel: { name: string; location?: string };
  guest?: { name: string; email?: string };
  guestCount: number;
  meals: Array<{ type: string; name?: string; time: string }>;
};

type Props = {
  bookings: CalendarBooking[];
  heading?: string;
  showGuestNames?: boolean;
};

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatLongDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en", { dateStyle: "full" })
    .format(new Date(year, month - 1, day));
}

const mainMealTypes = ["Breakfast", "Lunch", "Dinner"];

export default function BookingCalendar({
  bookings,
  heading = "Booking calendar",
  showGuestNames = false,
}: Props) {
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState(() => dateKey(new Date()));
  const bookingsByDate = useMemo(() => {
    const grouped = new Map<string, CalendarBooking[]>();
    bookings.filter((booking) => booking.status !== "cancelled").forEach((booking) => {
      grouped.set(booking.date, [...(grouped.get(booking.date) || []), booking]);
    });
    return grouped;
  }, [bookings]);
  const firstDay = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1).getDay();
  const daysInMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 0).getDate();
  const days = [
    ...Array.from({ length: firstDay }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];
  const selectedBookings = bookingsByDate.get(selectedDate) || [];
  const todayKey = dateKey(new Date());

  return (
    <section className="admin-card booking-calendar-panel" aria-label={heading}>
      <div className="admin-card-heading">
        <div><h2>{heading}</h2><p>Select a highlighted date to review its bookings and meal times.</p></div>
        <CalendarDays size={19} aria-hidden="true" />
      </div>
      <div className="booking-calendar-layout">
        <div>
          <div className="booking-calendar-month">
            <b>{new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(visibleMonth)}</b>
            <div>
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => setVisibleMonth((month) => new Date(month.getFullYear(), month.getMonth() - 1, 1))}
              ><ChevronLeft size={17} /></button>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => setVisibleMonth((month) => new Date(month.getFullYear(), month.getMonth() + 1, 1))}
              ><ChevronRight size={17} /></button>
            </div>
          </div>
          <div className="booking-calendar-grid" role="group" aria-label="Choose a booking date">
            {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((day) => (
              <span className="booking-calendar-weekday" key={day}>{day}</span>
            ))}
            {days.map((day, index) => {
              if (day === null) return <span className="booking-calendar-empty" key={`empty-${index}`} aria-hidden="true" />;
              const date = dateKey(new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), day));
              const count = bookingsByDate.get(date)?.length || 0;
              const dateBookings = bookingsByDate.get(date) || [];
              const mealTypesByBranch = new Map<string, Set<string>>();
              dateBookings.forEach((booking) => {
                const branchKey = `${booking.hotel.name}|${booking.hotel.location || ""}`;
                const branchMeals = mealTypesByBranch.get(branchKey) || new Set<string>();
                booking.meals.forEach((meal) => branchMeals.add(meal.type));
                mealTypesByBranch.set(branchKey, branchMeals);
              });
              const isFull = [...mealTypesByBranch.values()].some(
                (types) => mainMealTypes.every((type) => types.has(type)),
              );
              const isPartial = count > 0 && !isFull;
              const selected = date === selectedDate;
              return (
                <button
                  type="button"
                  key={date}
                  className={`booking-calendar-day${count ? " has-bookings" : ""}${isPartial ? " is-partial" : ""}${isFull ? " is-full" : ""}${selected ? " is-selected" : ""}${date === todayKey ? " is-today" : ""}`}
                  aria-pressed={selected}
                  aria-label={`${formatLongDate(date)}${count ? `, ${count} booking${count === 1 ? "" : "s"}` : ""}`}
                  onClick={() => setSelectedDate(date)}
                >
                  <span>{day}</span>
                  {count > 0 && <i aria-hidden="true">{count}</i>}
                </button>
              );
            })}
          </div>
          <p className="booking-calendar-legend"><i /> Bookings scheduled</p>
        </div>
        <aside className="booking-calendar-details" aria-live="polite">
          <h3>{formatLongDate(selectedDate)}</h3>
          {!selectedBookings.length ? (
            <p className="booking-calendar-empty-state">No bookings for this date.</p>
          ) : selectedBookings.map((booking) => (
            <article className="booking-calendar-entry" key={booking.id}>
              <div>
                <b>{showGuestNames ? booking.guest?.name || "Guest" : "Guest booking"}</b>
                <span>{booking.hotel.name}{booking.hotel.location ? ` · ${booking.hotel.location}` : ""}</span>
                <small>{booking.guestCount} guest{booking.guestCount === 1 ? "" : "s"}</small>
              </div>
              <ul>
                {booking.meals.map((meal, index) => (
                  <li key={`${booking.id}-${meal.type}-${meal.time}-${index}`}>
                    <span>{meal.name || meal.type}</span><b>{meal.time}</b>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </aside>
      </div>
    </section>
  );
}
