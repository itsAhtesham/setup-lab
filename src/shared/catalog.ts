// Only this local catalog determines which executables can run.
export const catalog = {
  node: {
    label: "Node.js",
    binary: "node",
    apt: "nodejs",
    brew: "node",
    minimum: "20.19.0",
    hint: "Install a current Node.js LTS release.",
  },
  git: {
    label: "Git",
    binary: "git",
    apt: "git",
    brew: "git",
    minimum: "2.30.0",
    hint: "Install Git through your OS package manager.",
  },
  python: {
    label: "Python",
    binary: "python3",
    apt: "python3",
    brew: "python",
    minimum: "3.10.0",
    hint: "Install Python 3 and check python3 is on PATH.",
  },
  go: {
    label: "Go",
    binary: "go",
    apt: "golang-go",
    brew: "go",
    minimum: "1.22.0",
    hint: "Install Go and add its bin directory to PATH.",
  },
  rust: {
    label: "Rust",
    binary: "rustc",
    apt: "rustc",
    brew: "rust",
    minimum: "1.75.0",
    hint: "Install Rust using rustup or your package manager.",
  },
} as const;
export type Tool = keyof typeof catalog;
export const tools = Object.keys(catalog) as Tool[];
