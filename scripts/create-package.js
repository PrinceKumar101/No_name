
// Custom script for automatically creating a workspace package.
// Usage: pnpm create-package <package-name>

import fs from "node:fs";
import path from "node:path";

const packageName = process.argv[2]?.trim();

// Workspace configuration
const WORKSPACE_SCOPE = "@repo";
const TYPESCRIPT_CONFIG = "@repo/typescript-config";

if (!packageName) {
  console.error("❌ Please provide a package name.");
  process.exit(1);
}

if (!/^[a-z0-9-]+$/.test(packageName)) {
  console.error(
    "❌ Package name must contain only lowercase letters, numbers, and hyphens.",
  );
  process.exit(1);
}

const rootDir = process.cwd();
const rootPkgPath = path.join(rootDir, "package.json");

// Verify root package.json
if (!fs.existsSync(rootPkgPath)) {
  console.error("❌ Root package.json not found.");
  process.exit(1);
}

// Verify TypeScript configuration package
const tsConfigPath = path.join(
  rootDir,
  "packages",
  "typescript-config",
  "package.json",
);

if (!fs.existsSync(tsConfigPath)) {
  console.error("❌ TypeScript config package not found.");
  process.exit(1);
}

const tsConfigPkg = JSON.parse(fs.readFileSync(tsConfigPath, "utf8"));

if (tsConfigPkg.name !== TYPESCRIPT_CONFIG) {
  console.error(
    `❌ Expected ${TYPESCRIPT_CONFIG}, found ${tsConfigPkg.name}`,
  );
  process.exit(1);
}

const fullPackageName = `${WORKSPACE_SCOPE}/${packageName}`;
const packageDir = path.join(rootDir, "packages", packageName);

// Prevent overwriting existing packages
if (fs.existsSync(packageDir)) {
  console.error(`❌ Package "${packageName}" already exists.`);
  process.exit(1);
}

const srcDir = path.join(packageDir, "src");

fs.mkdirSync(srcDir, { recursive: true });

function writeJson(file, data) {
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
}

function writeFile(file, content) {
  fs.writeFileSync(file, `${content.trimStart()}\n`);
}

// Create package.json
writeJson(path.join(packageDir, "package.json"), {
  name: fullPackageName,
  private: true,
  type: "module",
  version: "0.0.0",
  exports: "./src/index.ts",
  scripts: {
    lint: "biome check .",
    "lint:fix": "biome check --write .",
  },
  devDependencies: {
    [TYPESCRIPT_CONFIG]: "workspace:*",
  },
});

// Create tsconfig.json
writeJson(path.join(packageDir, "tsconfig.json"), {
  extends: `${TYPESCRIPT_CONFIG}/base.json`,
  include: ["src"],
});

// Create index.ts
writeFile(
  path.join(srcDir, "index.ts"),
  `
// Public exports
export {};
`,
);

console.log(`✅ Created ${fullPackageName}`);
console.log(`📁 packages/${packageName}`);
