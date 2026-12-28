#!/bin/sh
# Builds the engine tools into engine/build
cd "$(dirname "$0")" && mkdir -p build || exit 1
STD=
if [ "$(uname)" = Darwin ]; then
  # Some Command Line Tools installs have an incomplete C++ header folder that hides the SDK's complete one.
  H="$(xcrun --show-sdk-path)/usr/include/c++/v1"
  [ -f "$H/cmath" ] && STD="-nostdinc++ -isystem $H"
fi
for t in bench wavtool jttytest scantest; do c++ -std=c++17 -O2 -w $STD -Ivendor/fldigi $t.cpp vendor/fldigi/pskvaricode.cxx -o build/$t || exit 1; done
