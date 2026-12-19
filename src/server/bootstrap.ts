// The shell receives only a server-owned origin, a hex ID and a SHA-256 digest.
export function bootstrap(origin: string, id: string, sha: string) {
  return `#!/bin/bash
main() {
 set -eu
 dir=$(mktemp -d)
 trap 'rm -rf "$dir"' EXIT
 node_bin=node
 verify() {
   if command -v sha256sum >/dev/null; then
     actual=$(sha256sum "$1" | cut -d' ' -f1)
   else
     actual=$(shasum -a 256 "$1" | cut -d' ' -f1)
   fi
   [ -n "$2" ] && [ "$actual" = "$2" ] || { echo 'Checksum mismatch'; exit 1; }
 }
 if ! node -e 'process.exit(Number(process.versions.node.split(".")[0])<18?1:0)' 2>/dev/null; then
   case "$(uname -s)" in
     Darwin) os=darwin ;;
     Linux) os=linux ;;
     *) echo "Requires Linux or macOS"; exit 1 ;;
   esac
   case "$(uname -m)" in
     x86_64) cpu=x64 ;;
     arm64|aarch64) cpu=arm64 ;;
     *) echo 'Install Node 18+ manually'; exit 1 ;;
   esac
   echo 'Downloading temporary Node.js from nodejs.org'
   url=https://nodejs.org/dist/latest-v22.x
   curl -fsSL "$url/SHASUMS256.txt" -o "$dir/sums"
   archive=$(awk -v suffix="-$os-$cpu.tar.gz" 'index($2,suffix) && $2 ~ /^node-v22[.][0-9]+[.][0-9]+-(linux|darwin)-(x64|arm64)[.]tar[.]gz$/ {print $2; exit}' "$dir/sums")
   [ -n "$archive" ] || exit 1
   curl -fsSL "$url/$archive" -o "$dir/node.tar.gz"
   verify "$dir/node.tar.gz" "$(awk -v name="$archive" '$2==name {print $1}' "$dir/sums")"
   tar -xzf "$dir/node.tar.gz" -C "$dir" --strip-components=1
   node_bin="$dir/bin/node"
 fi
 curl -fsS "${origin}/api/setup/${id}/agent.cjs" -o "$dir/agent.cjs"
 verify "$dir/agent.cjs" "${sha}"
 "$node_bin" "$dir/agent.cjs" "${origin}" "${id}" </dev/tty
}
main
`;
}
