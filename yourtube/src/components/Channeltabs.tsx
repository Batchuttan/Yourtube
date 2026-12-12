import React from "react";
import { Button } from "./ui/button";

interface ChanneltabsProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  isOwner?: boolean;
}

const Channeltabs: React.FC<ChanneltabsProps> = ({
  activeTab,
  setActiveTab,
  isOwner = true,
}) => {
  const tabs = [
    { id: "videos", label: "Videos" },
    { id: "downloads", label: "Downloads" },
    { id: "shorts", label: "Shorts" },
    { id: "playlists", label: "Playlists" },
    { id: "community", label: "Community" },
    { id: "about", label: "About" },
  ];

  return (
    <div className="border-b dark:border-gray-800 px-4">
      <div className="flex gap-8 overflow-x-auto">
        {tabs.map((tab) => (
          <Button
            key={tab.id}
            variant="ghost"
            className={`px-0 py-4 border-b-2 rounded-none font-medium transition-colors ${activeTab === tab.id
              ? "border-black dark:border-white text-black dark:text-white"
              : "border-transparent text-gray-500 hover:text-black dark:hover:text-white"
              }`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </Button>
        ))}
      </div>
    </div>
  );
};

export default Channeltabs;
