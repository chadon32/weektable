import { hashString } from "@weektable/ai";
import { cn } from "@/lib/utils";

const GRADIENTS: [string, string][] = [
  ["#f6e8d8", "#eac9a8"],
  ["#e9efe4", "#c9d8bd"],
  ["#f9e3dc", "#efc0ae"],
  ["#eef0e0", "#d8ddb6"],
  ["#f7ead9", "#e6cdb0"],
  ["#e7ecec", "#c4d4d2"],
  ["#f8e7e0", "#ecc6b8"],
  ["#eff0e2", "#d9dcc0"],
  ["#f4e9db", "#e2ccae"],
  ["#eaeee6", "#ccd9c4"],
];

const GLYPHS: [RegExp, string][] = [
  [/salmon|fish|tuna|cod|tilapia/i, "🐟"],
  [/shrimp/i, "🦐"],
  [/taco|burrito|quesadilla|tortilla/i, "🌮"],
  [/pasta|spaghetti|ziti|alfredo|noodle/i, "🍝"],
  [/pancake|waffle/i, "🥞"],
  [/egg|frittata|omelet|scramble/i, "🍳"],
  [/yogurt|parfait|smoothie|oat/i, "🥣"],
  [/toast|bagel|sandwich|club|pita|wrap/i, "🥪"],
  [/salad|caprese|greens/i, "🥗"],
  [/soup|stew|chili|curry|risotto/i, "🍲"],
  [/pork|chop|bacon/i, "🥓"],
  [/beef|steak|burger|sirloin/i, "🥩"],
  [/chicken|turkey/i, "🍗"],
  [/bean|chickpea|tofu|lentil|veggie|vegetable|pepper/i, "🥦"],
  [/rice|teriyaki|stir|bowl/i, "🍛"],
];

const SIZES = {
  sm: "h-10 w-10 rounded-xl text-lg",
  md: "h-14 w-14 rounded-2xl text-2xl",
  lg: "h-24 w-24 rounded-3xl text-4xl",
} as const;

export function PlateTile({
  title,
  hint = "",
  size = "md",
  className,
}: {
  title: string;
  hint?: string;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const [from, to] = GRADIENTS[hashString(title) % GRADIENTS.length];
  const haystack = `${title} ${hint}`;
  const glyph = GLYPHS.find(([re]) => re.test(haystack))?.[1] ?? "🍽️";
  return (
    <div
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center shadow-inner",
        SIZES[size],
        className,
      )}
      style={{ background: `linear-gradient(135deg, ${from}, ${to})` }}
    >
      <span className="drop-shadow-sm">{glyph}</span>
    </div>
  );
}
