import React, { useEffect, useState } from "react";
import { useUser } from "@/lib/AuthContext";
import axiosInstance from "@/lib/axiosinstance";
import { Shield, Smartphone, Monitor, Globe, Clock, CheckCircle, XCircle, AlertCircle, Trash2, RefreshCw } from "lucide-react";

export default function SecurityPage() {
  const { user, login } = useUser();
  const [loading, setLoading] = useState(true);
  const [securityData, setSecurityData] = useState<any>(null);

  useEffect(() => {
    if (user?._id) {
      fetchSecurityData();
    }
  }, [user]);

  const fetchSecurityData = async () => {
    try {
      setLoading(true);
      const res = await axiosInstance.get(`/user/${user._id}`);
      setSecurityData(res.data);
    } catch (error) {
      console.error("Failed to fetch security data", error);
    } finally {
      setLoading(false);
    }
  };

  const revokeDevice = async (deviceObjectId: string) => {
    try {
      const res = await axiosInstance.delete(`/user/trusted-device/${user._id}/${deviceObjectId}`);
      setSecurityData(res.data);
      login(res.data, user?.theme || "system"); // Update context while preserving effective theme state if needed
    } catch (error) {
      console.error("Failed to revoke device", error);
    }
  };

  if (!user) {
    return (
      <main className="flex-1 p-8">
        <div className="text-red-500 font-medium">Please sign in to view security settings.</div>
      </main>
    );
  }

  if (loading || !securityData) {
    return (
      <main className="flex-1 p-8 flex items-center justify-center">
        <div className="text-gray-500 animate-pulse font-medium">Loading security data...</div>
      </main>
    );
  }

  const { trustedDevices = [], loginHistory = [] } = securityData;

  // Sort history newest first
  const sortedHistory = [...loginHistory].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  return (
    <main className="flex-1 overflow-y-auto p-8 max-w-5xl mx-auto w-full">
      <div className="flex items-center justify-between gap-3 mb-8">
        <div className="flex items-center gap-3">
          <Shield className="text-blue-500" size={32} />
          <h1 className="text-3xl font-bold">Account Security</h1>
        </div>
        <button
          onClick={fetchSecurityData}
          className="flex items-center gap-2 text-xs font-semibold px-3.5 py-2 rounded-lg border dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
        >
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh Activity
        </button>
      </div>

      <div className="space-y-8">
        {/* Trusted Devices Section */}
        <section className="bg-gray-50 dark:bg-gray-800 p-6 rounded-lg border dark:border-gray-700 shadow-sm">
          <div className="mb-6">
            <h2 className="text-xl font-semibold mb-2">Your Trusted Devices</h2>
            <p className="text-gray-600 dark:text-gray-400 text-sm">
              These devices have been verified via OTP. You won't be asked for an OTP when logging in from them until they expire.
            </p>
          </div>

          {trustedDevices.length === 0 ? (
            <div className="text-gray-500 text-sm italic bg-white dark:bg-gray-900 p-4 rounded-lg border dark:border-gray-700">
              No trusted devices found.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {trustedDevices.map((device: any) => (
                <div key={device._id} className="bg-white dark:bg-gray-900 border dark:border-gray-700 rounded-lg p-5 flex flex-col justify-between shadow-sm hover:shadow-md transition-shadow">
                  <div>
                    <div className="flex items-center gap-2 mb-3">
                      {device.deviceType === "Mobile" ? (
                        <Smartphone size={20} className="text-gray-500" />
                      ) : (
                        <Monitor size={20} className="text-gray-500" />
                      )}
                      <span className="font-semibold text-lg">{device.os} • {device.browser}</span>
                    </div>
                    <div className="text-sm text-gray-600 dark:text-gray-400 space-y-2">
                      <div className="flex items-center gap-2">
                        <Globe size={16} className="text-gray-400" />
                        {device.locationString || `${device.city}, ${device.state}, ${device.country}`}
                      </div>
                      <div className="flex items-center gap-2">
                        <Clock size={16} className="text-gray-400" />
                        Added: {new Date(device.addedOn).toLocaleDateString()}
                      </div>
                      {device.expiresOn && (
                        <div className="text-orange-600 dark:text-orange-400 font-medium text-xs mt-2 bg-orange-50 dark:bg-orange-900/20 inline-block px-2 py-1 rounded">
                          Expires: {new Date(device.expiresOn).toLocaleDateString()}
                        </div>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => revokeDevice(device._id)}
                    className="mt-5 self-start flex items-center gap-2 text-sm text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 dark:bg-red-900/20 dark:hover:bg-red-900/40 font-medium px-4 py-2 rounded-md transition-colors"
                  >
                    <Trash2 size={16} /> Revoke Access
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Login History Section */}
        <section className="bg-gray-50 dark:bg-gray-800 p-6 rounded-lg border dark:border-gray-700 shadow-sm">
          <div className="mb-6">
            <h2 className="text-xl font-semibold mb-2">Recent Login Activity</h2>
            <p className="text-gray-600 dark:text-gray-400 text-sm">
              Review your recent login attempts. If you see any suspicious activity, please secure your account immediately.
            </p>
          </div>

          <div className="overflow-x-auto bg-white dark:bg-gray-900 rounded-lg border dark:border-gray-700 shadow-sm">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-gray-500 uppercase bg-gray-100 dark:bg-gray-800 border-b dark:border-gray-700">
                <tr>
                  <th className="px-6 py-4">Status</th>
                  <th className="px-6 py-4">Date & Time</th>
                  <th className="px-6 py-4">Device & Browser</th>
                  <th className="px-6 py-4">Location & IP</th>
                </tr>
              </thead>
              <tbody className="divide-y dark:divide-gray-700">
                {sortedHistory.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-6 py-8 text-center text-gray-500 italic">No recent activity.</td>
                  </tr>
                ) : (
                  sortedHistory.map((log: any, index: number) => {
                    const isSuccess = log.status === "Success";
                    const isPending = log.status === "Pending OTP";

                    return (
                      <tr key={index} className="hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-2">
                            {isSuccess ? (
                              <CheckCircle size={18} className="text-green-500" />
                            ) : isPending ? (
                              <AlertCircle size={18} className="text-yellow-500" />
                            ) : (
                              <XCircle size={18} className="text-red-500" />
                            )}
                            <span className={`font-semibold ${isSuccess ? 'text-green-600 dark:text-green-400' : isPending ? 'text-yellow-600 dark:text-yellow-400' : 'text-red-600 dark:text-red-400'}`}>
                              {log.status}
                            </span>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-gray-700 dark:text-gray-300">
                          {new Date(log.timestamp).toLocaleString()}
                        </td>
                        <td className="px-6 py-4">
                          <div className="font-semibold text-gray-900 dark:text-white">{log.os}</div>
                          <div className="text-xs text-gray-500 mt-1">
                            {log.browser} • {log.deviceType}
                            {log.deviceModel ? ` (${log.deviceModel})` : ""}
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="font-medium text-gray-900 dark:text-white truncate max-w-[200px]" title={log.locationString}>
                            {log.city !== "Unknown" ? `${log.city}, ${log.country}` : "Unknown Location"}
                          </div>
                          <div className="text-xs text-gray-500 mt-1">{log.ip}</div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}