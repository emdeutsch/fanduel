"use client";

import { useBuilder } from "@/lib/store";
import { SALARY_CAP } from "@/lib/dp";

export default function SalaryBar() {
  const { salary } = useBuilder();
  const pct = Math.min(100, Math.round((salary / SALARY_CAP) * 100));
  return (
    <div className="w-full h-2 bg-gray-200 rounded overflow-hidden" title={`$${salary} / $${SALARY_CAP}`}>
      <div className="h-2 bg-blue-600" style={{ width: `${pct}%` }} />
    </div>
  );
}
