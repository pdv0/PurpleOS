# Chess engine

PurpleOS plays chess against [Stockfish](https://stockfishchess.org) (GPL-3.0).
The binary is not stored in this repository (it is ~98 MB).

1. Download the Windows build from https://stockfishchess.org/download/ (the "x86-64 / AVX2" or "universal" one).
2. Rename it to `stockfish.exe` and put it in `engines/stockfish/`.

Without it PurpleOS falls back to a small built-in engine, and you can also pick any UCI engine in the Chess tab.
The packaged exe (`npm run dist`) includes whatever is in `engines/` at build time.
