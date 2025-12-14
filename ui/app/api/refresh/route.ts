import { NextRequest, NextResponse } from "next/server";
import { exec } from "child_process";
import { promisify } from "util";
import path from "path";

const execAsync = promisify(exec);

export async function POST(req: NextRequest) {
  try {
    const projectRoot = path.resolve(process.cwd(), "..");
    const venvPython = path.join(projectRoot, ".venv", "bin", "python");
    const refreshScript = path.join(projectRoot, "scripts", "refresh_all.py");

    console.log("Starting complete data refresh pipeline...");
    console.log(`Project root: ${projectRoot}`);
    console.log(`Python: ${venvPython}`);
    console.log(`Script: ${refreshScript}`);

    // Run the complete refresh pipeline
    const { stdout, stderr } = await execAsync(
      `"${venvPython}" "${refreshScript}"`,
      {
        cwd: projectRoot,
        timeout: 180000, // 3 minute timeout for complete pipeline
        maxBuffer: 1024 * 1024 * 10, // 10MB buffer for output
      }
    );

    const output = stdout + (stderr ? `\nStderr: ${stderr}` : "");
    console.log("Refresh output:", output);

    return NextResponse.json({
      success: true,
      message: "Data refresh completed successfully",
      output: output,
      timestamp: new Date().toISOString(),
    });

  } catch (error: any) {
    console.error("Error refreshing data:", error);

    // Check if it's a timeout
    if (error.killed || error.signal === 'SIGTERM') {
      return NextResponse.json(
        {
          error: "Refresh operation timed out. This may indicate an issue with the FanDuel API or network connection.",
          success: false,
          details: error?.message
        },
        { status: 504 }
      );
    }

    // Include stdout/stderr from failed process if available
    const errorDetails = error?.stdout || error?.stderr || error?.message || "Unknown error";

    return NextResponse.json(
      {
        error: "Failed to refresh data",
        success: false,
        details: errorDetails
      },
      { status: 500 }
    );
  }
}
