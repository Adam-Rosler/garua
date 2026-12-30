#!/bin/bash
# Builds the audio core: mixer.wasm (shared memory, used when the page is cross-origin isolated), mixer.ns.wasm (plain memory), layout.ts.
# Needs clang with the wasm32 target and wasm-ld (any version >= 14). `build.sh native <dir>` makes libmixer.so for the offline tests instead.
set -e; cd "$(dirname "$0")"; W="-Wall -Wno-unused-function -Wno-psabi -Wno-pointer-to-int-cast -Wno-int-to-pointer-cast"
if [ "$1" = native ]; then clang -O3 -march=x86-64-v3 -ffast-math -fno-finite-math-only -fno-builtin -shared -fPIC -mcmodel=medium $W -o "$2/libmixer.so" mixer.c; exit; fi
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; clang -O1 -o "$T/layout" layout.c && "$T/layout" > layout.ts
F="--target=wasm32 -O3 -ffast-math -fno-finite-math-only -msimd128 -mbulk-memory -mnontrapping-fptoint -msign-ext -nostdlib -ffreestanding -fno-builtin -fvisibility=hidden $W"
L="--no-entry --import-memory --strip-all --export=ctl --export=out --export=init --export=process --export=__heap_base -z stack-size=65536"
clang $F -c mixer.c -o "$T/a.o" && wasm-ld $L --initial-memory=33554432 --max-memory=1073741824 "$T/a.o" -o mixer.ns.wasm
clang $F -matomics -pthread -c mixer.c -o "$T/b.o" && wasm-ld $L --shared-memory --initial-memory=33554432 --max-memory=1073741824 "$T/b.o" -o mixer.wasm
ls -l mixer.wasm mixer.ns.wasm layout.ts | awk '{print $5, $9}'
