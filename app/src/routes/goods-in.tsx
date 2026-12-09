import { createFileRoute } from "@tanstack/react-router";
import { GoodsInPage } from "@/modules/goods-in/goods-in";

export const Route = createFileRoute("/goods-in")({ component: GoodsInPage });
