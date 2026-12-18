"use strict";

// GIF89a with one exact grayscale palette for every frame.
function gifWriter(size) {
  const chunks = [];
  const word = n => [n & 255, n >> 8];
  const bytes = (...values) => chunks.push(Uint8Array.from(values));
  const ascii = text => chunks.push(new TextEncoder().encode(text));
  ascii("GIF89a");
  bytes(...word(size), ...word(size), 247, 16, 0);
  chunks.push(Uint8Array.from({ length: 768 }, (_, i) => Math.floor(i / 3)));
  bytes(33, 255, 11);
  ascii("NETSCAPE2.0");
  bytes(3, 1, 0, 0, 0);

  function frame(pixels, delay) {
    bytes(33, 249, 4, 4, ...word(delay), 0, 0);
    bytes(44, 0, 0, 0, 0, ...word(size), ...word(size), 0, 8);
    // Reset the LZW dictionary before a tenth bit is needed.
    const data = new Uint8Array(size * size * 2 + 16);
    let used = 0, bits = 0, buffer = 0;
    function write(code) {
      buffer |= code << bits;
      bits += 9;
      while (bits >= 8) {
        data[used++] = buffer & 255;
        buffer >>>= 8;
        bits -= 8;
      }
    }
    const dict = new Map();
    write(256);
    let prefix = pixels[0];
    for (let i = 4; i < pixels.length; i += 4) {
      const value = pixels[i];
      const key = prefix * 256 + value;
      const found = dict.get(key);
      if (found !== undefined) {
        prefix = found;
        continue;
      }
      write(prefix);
      if (dict.size === 250) {
        write(256);
        dict.clear();
      } else dict.set(key, 258 + dict.size);
      prefix = value;
    }
    write(prefix);
    write(257);
    if (bits) data[used++] = buffer;
    const blocks = new Uint8Array(used + Math.ceil(used / 255) + 1);
    let offset = 0;
    for (let i = 0; i < used; i += 255) {
      const count = Math.min(255, used - i);
      blocks[offset++] = count;
      blocks.set(data.subarray(i, i + count), offset);
      offset += count;
    }
    chunks.push(blocks);
  }
  return { frame, finish: () => new Blob([...chunks, Uint8Array.of(59)], {type:"image/gif"}) };
}

const exportButton = document.getElementById("export-gif");
exportButton.onclick = async () => {
  const size = 640, fps = 15;
  const count = motion.mode === "off" ? 1 : 6 * fps;
  const { time, playing, speed: rate } = motion;
  const main = document.querySelector("main");
  const screen = context;
  setPlaying(false);
  exportButton.disabled = true;
  main.inert = true;
  try {
    const gif = gifWriter(size);
    const target = document.createElement("canvas");
    target.width = target.height = size;
    const ctx = target.getContext("2d", {willReadFrequently:true});
    for (let i = 0; i < count; i++) {
      ctx.resetTransform();
      ctx.fillStyle = "#101010";
      ctx.fillRect(0, 0, size, size);
      ctx.translate(size / 2, size / 2);
      ctx.scale(size / 600, size / 600);
      // Restore screen state before yielding to the browser.
      try {
        context = ctx;
        motion.time = time + i * rate / fps;
        drawScene(600, 600);
      } finally {
        context = screen;
        motion.time = time;
      }
      const delay = Math.round((i+1)*100/fps) - Math.round(i*100/fps);
      gif.frame(ctx.getImageData(0,0,size,size).data, delay);
      exportButton.textContent = 'GIF ' + Math.round(100*(i+1)/count) + '%';
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(gif.finish());
    link.download = [settings.object, motion.mode, settings.seed, Date.now()].join("-") + ".gif";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  } catch (error) {
    console.error(error);
    alert("GIF export failed. Please try again.");
  } finally {
    main.inert = false;
    exportButton.disabled = false;
    exportButton.textContent = "Export GIF";
    setPlaying(playing);
  }
};
