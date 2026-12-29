import type { Metadata } from "next";
import { OrderBookPage } from "@/components/labs/lab-pages";
import { pageMetadata } from "@/lib/content/entries";

export const metadata: Metadata = pageMetadata({
  title: "Order book simulator: trade in a working limit order book",
  description: "See how a stock exchange matches orders. Join a queue, buy at market, watch the spread, then race a fast matching engine against a simple one in your own browser.",
  path: "/labs/order-book/",
  image: "labs-order-book",
});

export default function OrderBook() {
  return <OrderBookPage />;
}
