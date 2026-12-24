import { redirect } from "next/navigation";

// The seller area opens on Ongoing orders; "Home" in the menu is the store itself.
export default function SellerHome() {
  redirect("/seller/ongoing");
}
