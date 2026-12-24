import type { Metadata } from "next";
import { CartTitle, CartView } from "./cart-view";

export const metadata: Metadata = { title: "Your cart" };

export default function CartPage() {
  return (
    <>
      <CartTitle />
      <CartView />
    </>
  );
}
