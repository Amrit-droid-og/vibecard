#!/usr/bin/env bash
# Proves scripts/check-copy.sh catches one planted violation per rule. Works on temp copies
# of the tree, never on the real one. Exits 0 only when the clean copy passes and all six
# planted violations fail the gate with the expected message.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

rsync -a --exclude node_modules --exclude .next --exclude .git --exclude samples "$ROOT/" "$WORK/base/"

run_gate() {
  (cd "$1" && bash scripts/check-copy.sh 2>/dev/null)
}

if ! OUT="$(run_gate "$WORK/base")"; then
  echo "$OUT"
  echo "gate: the clean tree does not pass, so planted results would mean nothing"
  exit 1
fi
echo "baseline: clean tree passes"

# Each case: name, expected FAIL message, and a plant function run inside the copy.
plant_emoji()     { printf 'export const planted = "launch \xf0\x9f\x9a\x80";\n' > components/ZzPlant.tsx; }
plant_banned()    { printf 'export const planted = "A robust tool.";\n' > components/ZzPlant.tsx; }
plant_forbidden() { printf 'export const planted = "Scored by an LLM.";\n' > components/ZzPlant.tsx; }
plant_exclaim()   { printf 'export const planted = "Done%s";\n' '!' > components/ZzPlant.tsx; }
plant_emdash()    { printf '\nScores per genre \xe2\x80\x94 plain text.\n' >> README.md; }
plant_caption()   { printf 'export const planted = "Score it now%s";\n' '!' > remotion/src/zz-plant.ts; }
plant_docs()      { printf '\nA seamless way to read repos.\n' >> docs/faq.md; }
plant_news()      { mkdir -p app/changelog && printf 'export default function Page() {\n  return null;\n}\n' > app/changelog/page.tsx; }

CASES="emoji:emoji found
banned:banned marketing word
forbidden:forbidden reference
exclaim:exclamation mark
emdash:em or en dash
caption:exclamation mark
docs:banned marketing word
news:news surface"

CAUGHT=0
TOTAL=0
while IFS=: read -r name expected; do
  TOTAL=$((TOTAL + 1))
  dir="$WORK/case-$name"
  cp -a "$WORK/base" "$dir"
  (cd "$dir" && "plant_$name")
  if OUT="$(run_gate "$dir")"; then
    echo "missed: $name (gate exited 0)"
  elif printf '%s\n' "$OUT" | grep -q "FAIL: $expected"; then
    echo "caught: $name ($expected)"
    CAUGHT=$((CAUGHT + 1))
  else
    echo "missed: $name (gate failed but without \"$expected\")"
  fi
done <<< "$CASES"

echo "copy gate: $CAUGHT of $TOTAL planted violations caught"
[ "$CAUGHT" -eq "$TOTAL" ]
