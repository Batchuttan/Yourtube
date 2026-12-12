import Header from "@/components/Header";
import Sidebar from "@/components/Sidebar";
import { Toaster } from "@/components/ui/sonner";
import "@/styles/globals.css";
import type { AppProps } from "next/app";
import { ThemeProvider } from "next-themes";
import { UserProvider } from "../lib/AuthContext";
import { GoogleOAuthProvider } from '@react-oauth/google';
import { useState, useEffect } from "react";
import Link from "next/link";
import { Home, Flame, Tv2, Video, History } from "lucide-react";

export default function App({ Component, pageProps, router }: AppProps) {
  const isCallRoom = router.pathname === "/call/[roomId]";
  const isWatchPage = router.pathname === "/watch/[id]";
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useState(false);

  useEffect(() => {
    setDrawerOpen(false);
  }, [router.asPath]);

  const handleToggleMenu = () => {
    if (isWatchPage || (typeof window !== "undefined" && window.innerWidth < 768)) {
      setDrawerOpen((prev) => !prev);
    } else {
      setDesktopSidebarCollapsed((prev) => !prev);
    }
  };

  return (
    <GoogleOAuthProvider clientId="596396009211-cg0tn2u7vicjvg58qugp68bfvgfirr2l.apps.googleusercontent.com">
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
        <UserProvider>
          <div className="min-h-screen bg-white text-black dark:bg-[#0f0f0f] dark:text-[#f1f1f1] overflow-x-hidden">
            <title>Your-Tube Clone</title>
            <Header onToggleSidebar={handleToggleMenu} />
            <Toaster />
            <div className="flex relative min-h-[calc(100vh-56px)]">
              {!isCallRoom && (
                <Sidebar
                  isMobileOpen={drawerOpen}
                  forceOverlay={isWatchPage}
                  isDesktopCollapsed={desktopSidebarCollapsed}
                  onCloseMobile={() => setDrawerOpen(false)}
                />
              )}
              <div className={`flex-1 min-w-0 ${!isCallRoom ? "pb-16 md:pb-0" : ""}`}>
                <Component {...pageProps} />
              </div>
            </div>

            {/* Mobile & Tablet Quick Bottom Navigation Bar */}
            {!isCallRoom && (
              <nav
                aria-label="Mobile navigation"
                className="fixed bottom-0 inset-x-0 z-30 md:hidden h-14 bg-white/95 dark:bg-[#0f0f0f]/95 backdrop-blur-md border-t border-gray-200 dark:border-white/10 flex items-center justify-around px-1"
              >
                <Link
                  href="/"
                  className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-[10px] font-medium ${
                    router.pathname === "/" ? "text-red-600 dark:text-white" : "text-gray-600 dark:text-gray-400"
                  }`}
                >
                  <Home className="w-5 h-5" />
                  <span>Home</span>
                </Link>
                <Link
                  href="/explore"
                  className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-[10px] font-medium ${
                    router.pathname === "/explore" ? "text-red-600 dark:text-white" : "text-gray-600 dark:text-gray-400"
                  }`}
                >
                  <Flame className="w-5 h-5" />
                  <span>Explore</span>
                </Link>
                <Link
                  href="/call"
                  className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-[10px] font-medium ${
                    router.pathname.startsWith("/call") ? "text-red-500" : "text-gray-600 dark:text-gray-400"
                  }`}
                >
                  <Video className="w-5 h-5 text-red-500" />
                  <span>Calls</span>
                </Link>
                <Link
                  href="/subscriptions"
                  className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-[10px] font-medium ${
                    router.pathname === "/subscriptions" ? "text-red-600 dark:text-white" : "text-gray-600 dark:text-gray-400"
                  }`}
                >
                  <Tv2 className="w-5 h-5" />
                  <span>Subs</span>
                </Link>
                <Link
                  href="/history"
                  className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-[10px] font-medium ${
                    router.pathname === "/history" ? "text-red-600 dark:text-white" : "text-gray-600 dark:text-gray-400"
                  }`}
                >
                  <History className="w-5 h-5" />
                  <span>Library</span>
                </Link>
              </nav>
            )}
          </div>
        </UserProvider>
      </ThemeProvider>
    </GoogleOAuthProvider>
  );
}
