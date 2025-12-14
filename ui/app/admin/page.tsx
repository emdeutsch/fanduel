"use client";

import { useState } from "react";

export default function AdminPage() {
  const [xAuthToken, setXAuthToken] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [tokenStatus, setTokenStatus] = useState<string | null>(null);
  const [tokenLoading, setTokenLoading] = useState(false);
  const [refreshStatus, setRefreshStatus] = useState<string | null>(null);
  const [refreshLoading, setRefreshLoading] = useState(false);
  const [refreshResults, setRefreshResults] = useState<any[]>([]);

  const handleUpdateToken = async () => {
    if (!xAuthToken.trim()) {
      setTokenStatus("Error: X-Auth-Token is required");
      return;
    }

    setTokenLoading(true);
    setTokenStatus(null);
    try {
      const res = await fetch("/api/config/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          x_auth_token: xAuthToken,
          fanduel_email: email || undefined,
          fanduel_password: password || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }

      setTokenStatus("✓ Token updated successfully!");
      setXAuthToken("");
      setEmail("");
      setPassword("");
      setTimeout(() => setTokenStatus(null), 5000);
    } catch (error: any) {
      setTokenStatus(`Error: ${error?.message || error}`);
    } finally {
      setTokenLoading(false);
    }
  };

  const handleRefreshData = async () => {
    setRefreshLoading(true);
    setRefreshStatus(null);
    setRefreshResults([]);

    try {
      const res = await fetch("/api/refresh", {
        method: "POST",
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data?.error || data?.details || `HTTP ${res.status}`);
      }

      if (data.success) {
        setRefreshStatus("✓ All data refreshed successfully!");
        // Parse output into results for display
        if (data.output) {
          const outputLines = data.output.split('\n').filter((line: string) => line.trim());
          setRefreshResults([{
            script: "complete_pipeline",
            success: true,
            output: outputLines.join('\n')
          }]);
        }
      } else {
        setRefreshStatus("⚠ Refresh completed with warnings. Check details below.");
        setRefreshResults(data.results || []);
      }

      setTimeout(() => {
        if (data.success) setRefreshStatus(null);
      }, 8000);
    } catch (error: any) {
      setRefreshStatus(`Error: ${error?.message || error}`);
      setRefreshResults([{
        script: "error",
        success: false,
        error: error?.message || String(error)
      }]);
    } finally {
      setRefreshLoading(false);
    }
  };

  return (
    <main className="mx-auto max-w-4xl p-4 sm:p-6 space-y-8">
      <div>
        <h1 className="text-2xl font-semibold mb-2">Admin Settings</h1>
        <p className="text-gray-600 text-sm">
          Update your FanDuel authentication token and refresh data for the new week.
        </p>
      </div>

      {/* Token Update Section */}
      <section className="bg-white rounded-xl shadow-sm ring-1 ring-slate-200 p-6 space-y-4">
        <div>
          <h2 className="text-lg font-medium mb-1">Update FanDuel Token</h2>
          <p className="text-sm text-gray-600">
            Get your token from FanDuel by inspecting network requests in your browser's
            developer tools (look for the X-Auth-Token header).
          </p>
        </div>

        <div className="space-y-3">
          <div>
            <label htmlFor="xAuthToken" className="block text-sm font-medium text-gray-700 mb-1">
              X-Auth-Token <span className="text-red-500">*</span>
            </label>
            <textarea
              id="xAuthToken"
              value={xAuthToken}
              onChange={(e) => setXAuthToken(e.target.value)}
              placeholder="eyJraWQiOiIyIiwiYWxnIjoiUlMyNTYifQ..."
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm"
              rows={4}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
                Email (optional)
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="your@email.com"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1">
                Password (optional)
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleUpdateToken}
            disabled={tokenLoading || !xAuthToken.trim()}
            className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed font-medium"
          >
            {tokenLoading ? "Updating..." : "Update Token"}
          </button>
          {tokenStatus && (
            <span
              className={`text-sm ${
                tokenStatus.startsWith("✓") ? "text-green-600" : "text-red-600"
              }`}
            >
              {tokenStatus}
            </span>
          )}
        </div>
      </section>

      {/* Data Refresh Section */}
      <section className="bg-white rounded-xl shadow-sm ring-1 ring-slate-200 p-6 space-y-4">
        <div>
          <h2 className="text-lg font-medium mb-1">Refresh Data</h2>
          <p className="text-sm text-gray-600">
            Fetch the latest matchups, projections, and stats from FanDuel. This process may take
            1-2 minutes.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleRefreshData}
            disabled={refreshLoading}
            className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed font-medium"
          >
            {refreshLoading ? "Refreshing..." : "Refresh All Data"}
          </button>
          {refreshStatus && (
            <span
              className={`text-sm ${
                refreshStatus.startsWith("✓")
                  ? "text-green-600"
                  : refreshStatus.startsWith("⚠")
                  ? "text-yellow-600"
                  : "text-red-600"
              }`}
            >
              {refreshStatus}
            </span>
          )}
        </div>

        {refreshResults.length > 0 && (
          <div className="border-t pt-4 space-y-2">
            <h3 className="text-sm font-medium text-gray-700">Refresh Results:</h3>
            <div className="space-y-2">
              {refreshResults.map((result, idx) => (
                <div
                  key={idx}
                  className={`p-3 rounded-md text-sm ${
                    result.success
                      ? "bg-green-50 border border-green-200"
                      : "bg-red-50 border border-red-200"
                  }`}
                >
                  <div className="font-medium">
                    {result.success ? "✓" : "✗"} {result.script}
                  </div>
                  <div className="text-xs mt-1 text-gray-600">
                    {result.output || result.error}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Instructions */}
      <section className="bg-blue-50 border border-blue-200 rounded-xl p-6 space-y-3">
        <h3 className="font-medium text-blue-900">How to get your FanDuel token:</h3>
        <ol className="list-decimal list-inside space-y-2 text-sm text-blue-800">
          <li>Log into FanDuel in your browser</li>
          <li>Open Developer Tools (F12 or right-click → Inspect)</li>
          <li>Go to the Network tab</li>
          <li>Refresh the page or navigate around FanDuel</li>
          <li>Look for API requests (they often start with "api" or contain "fanduel")</li>
          <li>Click on a request and find the "X-Auth-Token" header in the Request Headers</li>
          <li>Copy the entire token value (it's a long string starting with "eyJ...")</li>
          <li>Paste it into the field above and click "Update Token"</li>
        </ol>
      </section>
    </main>
  );
}
