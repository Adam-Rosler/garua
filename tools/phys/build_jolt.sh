#!/usr/bin/env bash
# Builds src/phys/wasm/{jolt,cook}.{js,wasm}: Jolt Physics + the JoltPhysics.js 1.1.2 bindings + tools/phys/garua.cpp.
#   jolt.*  main-thread module: full `J` API (same WebIDL as npm jolt-physics 1.1.2) plus the g_* functions, SIMD, growing heap, single-threaded
#   cook.*  small worker module: builds mesh / hull / compound shapes and returns Jolt's binary state
# Usage: tools/phys/build_jolt.sh [setup|lib|jolt|cook|all|install]   (default all; install = copy a staged build into src/phys/wasm). Sources and the compiler live in assets_src/phys (git-ignored).
# Env: JOBS=4  OPT="-O3"  LTO=1  VARIANT=name (object directory suffix)  STAGE=1 (do not install)  DEV=1 (quick link for tests, implies STAGE)  PROF=1 (keep function names, implies STAGE)
#      CLOSURE=1 (Closure compiler for the glue code)
#      CHECK=1 (allocator that checks the whole heap at every malloc/free: finds writes over the end of a block; slow, implies STAGE)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; SRC="$ROOT/assets_src/phys"; OUT="${OUT:-$ROOT/src/phys/wasm}"; HERE="$ROOT/tools/phys"
JOBS="${JOBS:-4}"; OPT="${OPT:--O3}"; LTO="${LTO:-0}"; VARIANT="${VARIANT:-simd-local}"; WHAT="${1:-all}"
JOLT_COMMIT=1a14e5e68d25c425a70fd1f04dcad21339176615; JOLTJS_TAG=1.1.2; EMSDK_VERSION=7.0.5
mkdir -p "$SRC" "$OUT"
if [ "$WHAT" = setup ] || [ ! -d "$SRC/jolt/Jolt" ] || [ ! -f "$SRC/joltjs/JoltJS.idl" ] || [ ! -f "$SRC/emsdk/emsdk_env.sh" ]; then
  [ -f "$SRC/joltjs/JoltJS.idl" ] || git clone --depth 1 --branch "$JOLTJS_TAG" https://github.com/jrouwe/JoltPhysics.js "$SRC/joltjs"
  [ -d "$SRC/jolt/Jolt" ] || { git init -q "$SRC/jolt"; git -C "$SRC/jolt" fetch -q --depth 1 https://github.com/jrouwe/JoltPhysics "$JOLT_COMMIT"; git -C "$SRC/jolt" checkout -q FETCH_HEAD; }
  [ -f "$SRC/emsdk/emsdk_env.sh" ] || { git clone --depth 1 https://github.com/emscripten-core/emsdk "$SRC/emsdk"; "$SRC/emsdk/emsdk" install "$EMSDK_VERSION"; "$SRC/emsdk/emsdk" activate "$EMSDK_VERSION"; }
  [ "$WHAT" = setup ] && exit 0
fi
# shellcheck disable=SC1091
source "$SRC/emsdk/emsdk_env.sh" >/dev/null 2>&1
OBJ="$SRC/obj-$VARIANT"; mkdir -p "$OBJ/stage"
# finished files are renamed into place, so a page that loads meanwhile never sees half a build. STAGE=1 leaves them in obj-*/stage
# the glue code is made small by esbuild (seconds); CLOSURE=1 uses Google's compiler instead (5 % smaller, takes minutes)
small_() { [ "${DEV:-0}" = 1 ] || { "$ROOT/node_modules/.bin/esbuild" "$OBJ/stage/$1.js" --minify --format=esm --target=es2022 --legal-comments=none --log-level=error --outfile="$OBJ/stage/$1.min.js" && mv -f "$OBJ/stage/$1.min.js" "$OBJ/stage/$1.js"; }; }
install_() { if [ "${STAGE:-0}" = 1 ]; then ls -l "$OBJ/stage"/"$1".*; return; fi; for e in wasm js; do cp "$OBJ/stage/$1.$e" "$OUT/.$1.$e.new"; done; for e in wasm js; do mv -f "$OUT/.$1.$e.new" "$OUT/$1.$e"; done; ls -l "$OUT"/"$1".*; }
LTOF=""; [ "$LTO" = 1 ] && LTOF="-flto"
# Jolt uses its normal <Jolt/Math/...> includes. Resolve both solver
# entry points in this tree first, including for generated JS bindings.
TENSOR="$HERE/solvers/Jolt/Math/EigenValueSymmetric.h"
WHEELS="$HERE/solvers/Jolt/Math/GaussianElimination.h"
test -s "$TENSOR" && test -s "$WHEELS" || { echo "Missing GARÚA physics headers" >&2; exit 1; }
CXXF="-std=c++17 $OPT $LTOF -fno-rtti -fno-exceptions -ffp-contract=off -msimd128 -msse4.2 -DNDEBUG -DJPH_OBJECT_LAYER_BITS=32 -DJPH_DISABLE_CUSTOM_ALLOCATOR"
lib() {
  cd "$SRC/jolt"
  find Jolt -name '*.cpp' ! -path '*/ObjectStream/*' ! -path '*/Compute/*' ! -path '*/Shaders/*' ! -path '*/Hair/*' ! -path '*/Renderer/*' | sort > "$OBJ/list.txt"; echo Jolt/ObjectStream/SerializableObject.cpp >> "$OBJ/list.txt"
  : > "$OBJ/todo.txt"
  while read -r f; do o="$OBJ/$(echo "$f" | tr / _ | sed 's/\.cpp$/.o/')"; [ -f "$o" ] && [ "$o" -nt "$f" ] && [ "$o" -nt "$TENSOR" ] && [ "$o" -nt "$WHEELS" ] || echo "$f $o" >> "$OBJ/todo.txt"; done < "$OBJ/list.txt"
  echo "[lib] $(wc -l < "$OBJ/todo.txt") of $(wc -l < "$OBJ/list.txt") files to compile"
  if [ -s "$OBJ/todo.txt" ]; then
    export HERE SRC CXXF
    xargs -0 -P "$JOBS" -n 1 bash -c '
      dst="$1/$(echo "$2" | tr / _ | sed "s/\.cpp$/.o/")"
      em++ $CXXF -I"$HERE/solvers" -I"$SRC/jolt" -c "$2" -o "$dst" || { rm -f "$dst"; exit 255; }
    ' bash "$OBJ" < <(cut -d' ' -f1 "$OBJ/todo.txt" | tr '\n' '\0')
  fi
  ( cd "$OBJ" && rm -f libjolt.a && emar rcs libjolt.a $(sed 's:/:_:g; s:\.cpp$:.o:' list.txt) )
}
LINK="$OPT"; CLOSURE="--closure=${CLOSURE:-0}"; if [ "${DEV:-0}" = 1 ]; then LINK="-O1"; CLOSURE="--closure=0"; STAGE=1; fi; [ "${PROF:-0}" = 1 ] && { LINK="$LINK --profiling-funcs"; STAGE=1; }
[ "${CHECK:-0}" = 1 ] && { LINK="$LINK -s MALLOC=emmalloc-memvalidate"; STAGE=1; }
COMMON="-fno-rtti -fno-exceptions -msimd128 -msse4.2 $LINK $LTOF -s ALLOW_MEMORY_GROWTH=1 -s MAXIMUM_MEMORY=2147483648 -s EXPORT_ES6=1 -s MODULARIZE=1 -s NO_EXIT_RUNTIME=1 -s NO_FILESYSTEM=1 -s BINARYEN_IGNORE_IMPLICIT_TRAPS=1 -s WASM=1 -Wno-limited-postlink-optimizations"
jolt() {
  local W="$OBJ/glue"; mkdir -p "$W"; cd "$W"
  if [ ! -f glue.o ] || [ "$SRC/joltjs/JoltJS.idl" -nt glue.o ] || [ "$SRC/joltjs/JoltJS.h" -nt glue.o ] || [ "$TENSOR" -nt glue.o ] || [ "$WHEELS" -nt glue.o ]; then
    python3 "$EMSDK/upstream/emscripten/tools/webidl_binder.py" "$SRC/joltjs/JoltJS.idl" glue
    sed -i -e 's:thread_local::g' glue.cpp
    em++ $CXXF -I"$HERE/solvers" -I"$SRC/jolt" -include "$SRC/joltjs/JoltJS.h" -c glue.cpp -o glue.o
  fi
  em++ $CXXF -I"$HERE/solvers" -I"$SRC/jolt" -Wall -c "$HERE/garua.cpp" -o garua.o
  em++ $COMMON glue.o garua.o "$OBJ/libjolt.a" -o "$OBJ/stage/jolt.js" \
    --extern-pre-js "$SRC/joltjs/front-matter.js" --post-js glue.js --post-js "$SRC/joltjs/helpers.js" $CLOSURE \
    -s ALLOW_TABLE_GROWTH=1 -s ENVIRONMENT=web,node,worker -s EXPORT_NAME=Jolt -s STACK_SIZE=1048576 -s INITIAL_MEMORY=100663296 -s MEMORY_GROWTH_LINEAR_STEP=33554432 \
    -s EXPORTED_RUNTIME_METHODS=HEAP8,HEAPU8,HEAP16,HEAPU16,HEAP32,HEAPU32,HEAPF32,HEAPF64,UTF8ToString
  small_ jolt; install_ jolt
}
cook() {
  local W="$OBJ/glue"; mkdir -p "$W"; cd "$W"
  em++ $CXXF -I"$HERE/solvers" -I"$SRC/jolt" -Wall -c "$HERE/cook.cpp" -o cook.o
  em++ $COMMON cook.o "$OBJ/libjolt.a" -o "$OBJ/stage/cook.js" $CLOSURE \
    -s ENVIRONMENT=web,node,worker -s EXPORT_NAME=Cook -s STACK_SIZE=1048576 -s INITIAL_MEMORY=33554432 -s EXPORTED_RUNTIME_METHODS=HEAPU8,HEAPU32,HEAPF32
  small_ cook; install_ cook
}
case "$WHAT" in lib) lib;; jolt) jolt;; cook) cook;; install) STAGE=0; install_ jolt; install_ cook;; all) lib; cook; jolt;; esac
