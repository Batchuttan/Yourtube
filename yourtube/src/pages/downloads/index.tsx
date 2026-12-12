import React from "react";
import Head from "next/head";
import DownloadsContent from "@/components/DownloadsContent";

export default function DownloadsPage() {
  return (
    <>
      <Head>
        <title>Downloads | YourTube</title>
        <meta
          name="description"
          content="Manage your downloaded videos, subscription plan, and daily download quotas."
        />
      </Head>
      <main className="flex-1 overflow-y-auto p-6 max-w-6xl mx-auto w-full">
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-white">
            Downloads & Subscription Management
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Access your offline videos, monitor daily quotas, and manage device registrations.
          </p>
        </div>
        <DownloadsContent />
      </main>
    </>
  );
}
