// Safari cannot yet loop over a stream with "for await", which the PDF library does.
ReadableStream.prototype[Symbol.asyncIterator] ??= async function* () {
  const reader = this.getReader();
  try {
    for (;;) {
      const {value, done} = await reader.read();
      if (done) return;
      yield value;
    }
  } finally { reader.releaseLock(); }
};
