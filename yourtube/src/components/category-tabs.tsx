"use client";

import React, { useRef, useState, useEffect } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

const CATEGORIES = [
  "All",
  "Gaming",
  "Music",
  "Mixes",
  "Goalkeepers",
  "Premier League",
  "Anirudh Ravichander",
  "The Avengers",
  "FIFA",
  "FC Barcelona",
  "News",
  "Live",
  "Lionel Messi",
  "Tamil Cinema",
  "Technology",
  "Sports",
  "Podcasts",
  "Comedy",
  "Recently uploaded",
];

interface CategoryTabsProps {
  activeCategory?: string;
  onSelectCategory?: (category: string) => void;
}

export default function CategoryTabs({
  activeCategory = "All",
  onSelectCategory,
}: CategoryTabsProps) {
  const [selected, setSelected] = useState(activeCategory);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [showLeftScroll, setShowLeftScroll] = useState(false);
  const [showRightScroll, setShowRightScroll] = useState(true);

  useEffect(() => {
    setSelected(activeCategory);
  }, [activeCategory]);

  const checkScrollButtons = () => {
    if (!scrollRef.current) return;
    const { scrollLeft, scrollWidth, clientWidth } = scrollRef.current;
    setShowLeftScroll(scrollLeft > 10);
    setShowRightScroll(scrollLeft < scrollWidth - clientWidth - 10);
  };

  useEffect(() => {
    checkScrollButtons();
    window.addEventListener("resize", checkScrollButtons);
    return () => window.removeEventListener("resize", checkScrollButtons);
  }, []);

  const handleScroll = (direction: "left" | "right") => {
    if (!scrollRef.current) return;
    const scrollAmount = 300;
    scrollRef.current.scrollBy({
      left: direction === "left" ? -scrollAmount : scrollAmount,
      behavior: "smooth",
    });
    setTimeout(checkScrollButtons, 300);
  };

  const handleSelect = (category: string) => {
    setSelected(category);
    if (onSelectCategory) {
      onSelectCategory(category);
    }
  };

  return (
    <div className="relative sticky top-14 z-30 bg-white/95 dark:bg-[#0f0f0f]/95 backdrop-blur-md py-3 -mx-2 px-2 sm:px-0">
      {/* Left scroll chevron */}
      {showLeftScroll && (
        <div className="absolute left-0 top-0 bottom-0 z-10 flex items-center pr-6 bg-gradient-to-r from-white dark:from-[#0f0f0f] via-white/80 dark:via-[#0f0f0f]/80 to-transparent">
          <button
            onClick={() => handleScroll("left")}
            aria-label="Scroll left"
            className="w-8 h-8 rounded-full flex items-center justify-center bg-white dark:bg-[#0f0f0f] hover:bg-gray-100 dark:hover:bg-[#272727] text-gray-800 dark:text-white shadow-md border border-gray-200 dark:border-white/10 transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Categories chips container */}
      <div
        ref={scrollRef}
        onScroll={checkScrollButtons}
        className="flex gap-3 overflow-x-auto no-scrollbar scroll-smooth py-0.5 px-1"
        style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
      >
        {CATEGORIES.map((category) => {
          const isSelected = selected === category;
          return (
            <button
              key={category}
              onClick={() => handleSelect(category)}
              className={`whitespace-nowrap rounded-lg h-8 px-3 text-sm font-medium transition-colors shrink-0 cursor-pointer ${
                isSelected
                  ? "bg-black text-white dark:bg-white dark:text-black font-semibold"
                  : "bg-gray-100 hover:bg-gray-200 dark:bg-[#272727] dark:hover:bg-[#3f3f3f] text-gray-800 dark:text-[#f1f1f1]"
              }`}
            >
              {category}
            </button>
          );
        })}
      </div>

      {/* Right scroll chevron */}
      {showRightScroll && (
        <div className="absolute right-0 top-0 bottom-0 z-10 flex items-center pl-6 bg-gradient-to-l from-white dark:from-[#0f0f0f] via-white/80 dark:via-[#0f0f0f]/80 to-transparent">
          <button
            onClick={() => handleScroll("right")}
            aria-label="Scroll right"
            className="w-8 h-8 rounded-full flex items-center justify-center bg-white dark:bg-[#0f0f0f] hover:bg-gray-100 dark:hover:bg-[#272727] text-gray-800 dark:text-white shadow-md border border-gray-200 dark:border-white/10 transition-colors cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      )}
    </div>
  );
}
