import React, { useState } from "react";
import CategoryTabs from "@/components/category-tabs";
import Videogrid from "@/components/Videogrid";
import { Suspense } from "react";

export default function Home() {
  const [activeCategory, setActiveCategory] = useState("All");

  return (
    <main className="flex-1 px-4 sm:px-6 py-2 min-h-screen">
      <CategoryTabs
        activeCategory={activeCategory}
        onSelectCategory={setActiveCategory}
      />

      <Suspense fallback={<div className="text-sm text-gray-400 py-8 text-center">Loading videos...</div>}>
        <Videogrid activeCategory={activeCategory} />
      </Suspense>
    </main>
  );
}
