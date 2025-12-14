import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { x_auth_token, fanduel_email, fanduel_password } = body;

    if (!x_auth_token || typeof x_auth_token !== "string") {
      return NextResponse.json(
        { error: "x_auth_token is required and must be a string" },
        { status: 400 }
      );
    }

    // Read current config
    const projectRoot = path.resolve(process.cwd(), "..");
    const configPath = path.join(projectRoot, "config.json");

    let config: Record<string, string> = {};
    try {
      const content = await fs.readFile(configPath, "utf-8");
      config = JSON.parse(content);
    } catch (error) {
      // Config file doesn't exist or is invalid, start fresh
      config = {};
    }

    // Update with new values
    config.x_auth_token = x_auth_token.trim();
    if (fanduel_email) config.fanduel_email = fanduel_email.trim();
    if (fanduel_password) config.fanduel_password = fanduel_password.trim();

    // Write back to file
    await fs.writeFile(configPath, JSON.stringify(config, null, 2), "utf-8");

    return NextResponse.json({
      success: true,
      message: "Configuration updated successfully"
    });
  } catch (error: any) {
    console.error("Error updating config:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to update configuration" },
      { status: 500 }
    );
  }
}
