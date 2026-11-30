import { Coffee, Soup, Utensils } from "lucide-react";

type MenuPreviewMeal = {
  name: string;
  foods: string[];
  drinks?: string[];
  desserts: string[];
  note?: string;
};

type MenuPreviewProps = {
  brand: string;
  title?: string;
  subtitle?: string;
  meals: MenuPreviewMeal[];
  className?: string;
};

export default function MenuPreview({
  brand,
  title = "Today's Menu",
  subtitle = "Carefully prepared for your stay",
  meals,
  className = "",
}: MenuPreviewProps) {
  return (
    <div className={`menu-book${className ? ` ${className}` : ""}`}>
      <div className="menu-book-title">
        <span>{brand}</span>
        <h3>{title}</h3>
        <p>{subtitle}</p>
      </div>
      <div className="menu-meal-list">
        {meals.map(({ name, foods, drinks, desserts, note }) => {
          const Icon = name === "Breakfast" ? Coffee : name === "Dinner" || name === "Barbecue" ? Utensils : Soup;
          return (
            <section className="menu-meal" key={name}>
              <div className="menu-meal-heading">
                <span className="menu-meal-icon"><Icon size={15} /></span>
                <div><h4>{name}</h4><small>MENU SELECTION</small></div>
              </div>
              {!!foods.length && <div className="menu-recipe-category"><h5>Foods</h5><ul>{foods.map((recipe, index) => <li key={`${recipe}-${index}`}>{recipe}</li>)}</ul></div>}
              {!!drinks?.length && <div className="menu-recipe-category drink"><h5>Drinks</h5><ul>{drinks.map((drink, index) => <li key={`${drink}-${index}`}>{drink}</li>)}</ul></div>}
              {!!desserts.length && <div className="menu-recipe-category dessert"><h5>Desserts</h5><ul>{desserts.map((recipe, index) => <li key={`${recipe}-${index}`}>{recipe}</li>)}</ul></div>}
              {!foods.length && !drinks?.length && !desserts.length && <p className="menu-no-recipes">Menu selections will be added soon.</p>}
              {note && <p className="menu-meal-note">{note}</p>}
            </section>
          );
        })}
      </div>
    </div>
  );
}
