/**
 * Category icons. Categories store a short key in `icon` (the default
 * categories created by the server use emoji keys). The interface never shows
 * the emoji itself: every key maps to one line icon from lucide.
 */
import {
  Banknote,
  BookOpen,
  Briefcase,
  Bus,
  Car,
  Clapperboard,
  Coffee,
  Coins,
  CreditCard,
  Dog,
  Dumbbell,
  Fuel,
  Gamepad2,
  Gift,
  GraduationCap,
  House,
  Landmark,
  Laptop,
  Lightbulb,
  Package,
  Pill,
  Plane,
  ReceiptText,
  Repeat,
  Scissors,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Store,
  Tag,
  TrendingUp,
  UtensilsCrossed,
  Wallet,
  Wrench,
} from 'lucide-react';

/** Picker order for new categories: [key, icon, accessible name] */
export const CATEGORY_ICONS = [
  ['🍜', UtensilsCrossed, 'Food'],
  ['☕', Coffee, 'Coffee'],
  ['🛒', ShoppingCart, 'Groceries'],
  ['🛍️', ShoppingBag, 'Shopping'],
  ['🚌', Bus, 'Transport'],
  ['🚗', Car, 'Car'],
  ['⛽', Fuel, 'Fuel'],
  ['🏠', House, 'Home'],
  ['💡', Lightbulb, 'Utilities'],
  ['📱', Smartphone, 'Phone'],
  ['💊', Pill, 'Health'],
  ['🏋️', Dumbbell, 'Fitness'],
  ['📚', BookOpen, 'Books'],
  ['🎓', GraduationCap, 'Education'],
  ['🎬', Clapperboard, 'Entertainment'],
  ['🎮', Gamepad2, 'Games'],
  ['👕', Shirt, 'Clothes'],
  ['✈️', Plane, 'Travel'],
  ['🎁', Gift, 'Gift'],
  ['🐶', Dog, 'Pets'],
  ['💇', Scissors, 'Personal care'],
  ['🔧', Wrench, 'Repairs'],
  ['🧾', ReceiptText, 'Bills'],
  ['📦', Package, 'Other'],
  ['💼', Briefcase, 'Salary'],
  ['🏪', Store, 'Business'],
  ['💻', Laptop, 'Freelance'],
  ['📈', TrendingUp, 'Investments'],
  ['💰', Coins, 'Money'],
];

const BY_KEY = new Map(CATEGORY_ICONS.map(([key, icon]) => [key, icon]));
// Older keys and variants without the emoji presentation selector.
BY_KEY.set('🛍', ShoppingBag);
BY_KEY.set('✈', Plane);
BY_KEY.set('🏷️', Tag);

export function categoryIcon(key) {
  return BY_KEY.get(key) || Tag;
}

export const PAYMENT_ICONS = { cash: Banknote, card: CreditCard, bank: Landmark, wallet: Wallet, other: Repeat };
