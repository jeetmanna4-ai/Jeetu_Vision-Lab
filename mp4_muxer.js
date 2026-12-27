/* Jeetu Vision Lab — Standard Non-Fragmented Faststart ISO-BMFF MP4 Muxer (H.264 + AAC) */
(() => {
  "use strict";

  const TEXT_ENC = new TextEncoder();

  function u32(v) {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setUint32(0, v >>> 0, false);
    return b;
  }

  function u16(v) {
    const b = new Uint8Array(2);
    new DataView(b.buffer).setUint16(0, v & 0xffff, false);
    return b;
  }

  function concatBytes(parts) {
    let total = 0;
    for (let i = 0; i < parts.length; i++) total += parts[i].byteLength;
    const out = new Uint8Array(total);
    let off = 0;
    for (let i = 0; i < parts.length; i++) {
      out.set(parts[i], off);
      off += parts[i].byteLength;
    }
    return out;
  }

  function box(type, ...children) {
    const body = children.length === 1 ? children[0] : concatBytes(children);
    const out = new Uint8Array(8 + body.byteLength);
    new DataView(out.buffer).setUint32(0, out.byteLength >>> 0, false);
    out.set(TEXT_ENC.encode(type), 4);
    out.set(body, 8);
    return out;
  }

  function fullBox(type, version, flags, ...children) {
    const head = new Uint8Array(4);
    head[0] = version & 0xff;
    head[1] = (flags >>> 16) & 0xff;
    head[2] = (flags >>> 8) & 0xff;
    head[3] = flags & 0xff;
    return box(type, head, ...children);
  }

  function zeros(len) {
    return new Uint8Array(len);
  }

  function buildFtyp() {
    return box(
      "ftyp",
      TEXT_ENC.encode("isom"),
      u32(512),
      TEXT_ENC.encode("isom"),
      TEXT_ENC.encode("iso2"),
      TEXT_ENC.encode("avc1"),
      TEXT_ENC.encode("mp41")
    );
  }

  function buildMvhd(timescale, duration, nextTrackId) {
    const b = new Uint8Array(96);
    const dv = new DataView(b.buffer);
    dv.setUint32(0, 0, false); // creation_time
    dv.setUint32(4, 0, false); // modification_time
    dv.setUint32(8, timescale >>> 0, false);
    dv.setUint32(12, Math.min(0xffffffff, Math.round(duration)) >>> 0, false);
    dv.setUint32(16, 0x00010000, false); // rate 1.0
    dv.setUint16(20, 0x0100, false); // volume 1.0
    // matrix identity at offset 32..68
    dv.setUint32(32, 0x00010000, false);
    dv.setUint32(48, 0x00010000, false);
    dv.setUint32(64, 0x40000000, false);
    dv.setUint32(92, nextTrackId >>> 0, false);
    return fullBox("mvhd", 0, 0, b);
  }

  function buildTkhd(trackId, durationMovie, width, height, isAudio) {
    const b = new Uint8Array(80);
    const dv = new DataView(b.buffer);
    dv.setUint32(8, trackId >>> 0, false);
    dv.setUint32(16, Math.min(0xffffffff, Math.round(durationMovie)) >>> 0, false);
    // 20..27: reserved (8 bytes), 28..29: layer, 30..31: alternate_group
    dv.setUint16(32, isAudio ? 0x0100 : 0, false); // volume at byte 32 (ISO 14496-12)
    // 34..35: reserved (2 bytes), identity matrix at offset 36..72
    dv.setUint32(36, 0x00010000, false);
    dv.setUint32(52, 0x00010000, false);
    dv.setUint32(68, 0x40000000, false);
    dv.setUint32(72, isAudio ? 0 : ((width & 0xffff) << 16) >>> 0, false);
    dv.setUint32(76, isAudio ? 0 : ((height & 0xffff) << 16) >>> 0, false);
    return fullBox("tkhd", 0, 3, b); // flags=3 (enabled | in_movie)
  }

  function buildMdhd(timescale, duration) {
    const b = new Uint8Array(20);
    const dv = new DataView(b.buffer);
    dv.setUint32(8, timescale >>> 0, false);
    dv.setUint32(12, Math.min(0xffffffff, Math.round(duration)) >>> 0, false);
    dv.setUint16(16, 0x55c4, false); // "und"
    return fullBox("mdhd", 0, 0, b);
  }

  function buildHdlr(handlerType, name) {
    const b = new Uint8Array(20 + name.length + 1);
    b.set(TEXT_ENC.encode(handlerType), 4);
    b.set(TEXT_ENC.encode(name), 20);
    return fullBox("hdlr", 0, 0, b);
  }

  function buildDinf() {
    const url = fullBox("url ", 0, 1);
    const dref = fullBox("dref", 0, 0, u32(1), url);
    return box("dinf", dref);
  }

  function buildStts(deltas) {
    const runs = [];
    for (let i = 0; i < deltas.length; i++) {
      const d = Math.max(1, Math.round(deltas[i])) >>> 0;
      if (runs.length > 0 && runs[runs.length - 1].delta === d) {
        runs[runs.length - 1].count++;
      } else {
        runs.push({ count: 1, delta: d });
      }
    }
    const b = new Uint8Array(4 + runs.length * 8);
    const dv = new DataView(b.buffer);
    dv.setUint32(0, runs.length >>> 0, false);
    for (let i = 0; i < runs.length; i++) {
      dv.setUint32(4 + i * 8, runs[i].count >>> 0, false);
      dv.setUint32(8 + i * 8, runs[i].delta >>> 0, false);
    }
    return fullBox("stts", 0, 0, b);
  }

  function buildStss(keyIndices1Based) {
    const b = new Uint8Array(4 + keyIndices1Based.length * 4);
    const dv = new DataView(b.buffer);
    dv.setUint32(0, keyIndices1Based.length >>> 0, false);
    for (let i = 0; i < keyIndices1Based.length; i++) {
      dv.setUint32(4 + i * 4, keyIndices1Based[i] >>> 0, false);
    }
    return fullBox("stss", 0, 0, b);
  }

  function buildCtts(offsets) {
    const runs = [];
    for (let i = 0; i < offsets.length; i++) {
      const o = Math.max(0, Math.round(offsets[i])) >>> 0;
      if (runs.length > 0 && runs[runs.length - 1].off === o) {
        runs[runs.length - 1].count++;
      } else {
        runs.push({ count: 1, off: o });
      }
    }
    const b = new Uint8Array(4 + runs.length * 8);
    const dv = new DataView(b.buffer);
    dv.setUint32(0, runs.length >>> 0, false);
    for (let i = 0; i < runs.length; i++) {
      dv.setUint32(4 + i * 8, runs[i].count >>> 0, false);
      dv.setUint32(8 + i * 8, runs[i].off >>> 0, false);
    }
    return fullBox("ctts", 0, 0, b);
  }

  function buildStscSingle() {
    const b = new Uint8Array(16);
    const dv = new DataView(b.buffer);
    dv.setUint32(0, 1, false); // entry_count = 1
    dv.setUint32(4, 1, false); // first_chunk = 1
    dv.setUint32(8, 1, false); // samples_per_chunk = 1
    dv.setUint32(12, 1, false); // sample_description_index = 1
    return fullBox("stsc", 0, 0, b);
  }

  function buildStsz(sizes) {
    const b = new Uint8Array(8 + sizes.length * 4);
    const dv = new DataView(b.buffer);
    dv.setUint32(0, 0, false);
    dv.setUint32(4, sizes.length >>> 0, false);
    for (let i = 0; i < sizes.length; i++) {
      dv.setUint32(8 + i * 4, sizes[i] >>> 0, false);
    }
    return fullBox("stsz", 0, 0, b);
  }

  function buildStcoPlaceholder(count) {
    const b = new Uint8Array(4 + count * 4);
    new DataView(b.buffer).setUint32(0, count >>> 0, false);
    return fullBox("stco", 0, 0, b);
  }

  function buildVideoStsd(width, height, avcCBytes) {
    const entryHead = new Uint8Array(78);
    const dv = new DataView(entryHead.buffer);
    dv.setUint16(6, 1, false); // data_reference_index = 1
    dv.setUint16(24, width & 0xffff, false);
    dv.setUint16(26, height & 0xffff, false);
    dv.setUint32(28, 0x00480000, false); // horizresolution 72 dpi
    dv.setUint32(32, 0x00480000, false); // vertresolution 72 dpi
    dv.setUint16(40, 1, false); // frame_count = 1
    dv.setUint16(74, 0x0018, false); // depth = 24
    dv.setInt16(76, -1, false); // pre_defined = -1

    const avcCBox = box("avcC", avcCBytes);
    const paspBox = box("pasp", u32(1), u32(1));
    const colrBox = box("colr", TEXT_ENC.encode("nclx"), u16(1), u16(1), u16(1), new Uint8Array([0]));
    const avc1 = box("avc1", entryHead, avcCBox, paspBox, colrBox);
    return fullBox("stsd", 0, 0, u32(1), avc1);
  }

  function buildDefaultAudioSpecificConfig(sampleRate, channels) {
    const freqTable = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
    let idx = freqTable.indexOf(sampleRate);
    if (idx < 0) idx = 3; // fallback 48000
    const aot = 2; // AAC-LC
    const byte0 = ((aot << 3) | (idx >> 1)) & 0xff;
    const byte1 = (((idx & 1) << 7) | ((channels & 0x0f) << 3)) & 0xff;
    return new Uint8Array([byte0, byte1]);
  }

  function buildEsdsBox(audioSpecificConfig, bitrate) {
    const asc = audioSpecificConfig && audioSpecificConfig.byteLength > 0
      ? audioSpecificConfig
      : buildDefaultAudioSpecificConfig(48000, 2);

    // DecoderSpecificInfo (tag 0x05)
    const decSpecInfo = concatBytes([
      new Uint8Array([0x05, asc.byteLength & 0x7f]),
      asc,
    ]);

    // DecoderConfigDescriptor (tag 0x04)
    const dcdPayload = new Uint8Array(13 + decSpecInfo.byteLength);
    const dcdDv = new DataView(dcdPayload.buffer);
    dcdPayload[0] = 0x40; // Audio ISO/IEC 14496-3 (MPEG-4 AAC)
    dcdPayload[1] = 0x15; // streamType = 5 (Audio) << 2 | 1
    dcdDv.setUint32(5, Math.max(64000, bitrate) >>> 0, false); // maxBitrate
    dcdDv.setUint32(9, Math.max(64000, bitrate) >>> 0, false); // avgBitrate
    dcdPayload.set(decSpecInfo, 13);

    const decCfgDesc = concatBytes([
      new Uint8Array([0x04, dcdPayload.byteLength & 0x7f]),
      dcdPayload,
    ]);

    const slCfgDesc = new Uint8Array([0x06, 0x01, 0x02]);
    const esPayload = concatBytes([
      new Uint8Array([0x00, 0x02, 0x00]), // ES_ID=2, flags=0
      decCfgDesc,
      slCfgDesc,
    ]);

    const esDesc = concatBytes([
      new Uint8Array([0x03, esPayload.byteLength & 0x7f]),
      esPayload,
    ]);

    return fullBox("esds", 0, 0, esDesc);
  }

  function buildAudioStsd(channels, sampleRate, audioSpecificConfig, bitrate) {
    const head = new Uint8Array(28);
    const dv = new DataView(head.buffer);
    dv.setUint16(6, 1, false); // data_reference_index
    dv.setUint16(16, channels & 0xffff, false);
    dv.setUint16(18, 16, false); // sampleSize = 16
    dv.setUint32(24, ((sampleRate & 0xffff) << 16) >>> 0, false);
    const esds = buildEsdsBox(audioSpecificConfig, bitrate);
    const mp4a = box("mp4a", head, esds);
    return fullBox("stsd", 0, 0, u32(1), mp4a);
  }

  /**
   * Build a standard faststart (moov before mdat) MP4 Blob from WebCodecs EncodedVideoChunk
   * and optional EncodedAudioChunk payloads.
   */
  class MP4Muxer {
    constructor({ width, height, fps = 30, audioSampleRate = 48000, audioChannels = 2, audioBitrate = 192000 }) {
      this.width = width;
      this.height = height;
      this.fps = fps;
      this.videoTimescale = 90000;
      this.movieTimescale = 1000;
      this.audioSampleRate = audioSampleRate;
      this.audioChannels = audioChannels;
      this.audioBitrate = audioBitrate;

      this.avcDescription = null;
      this.audioDescription = null;
      this.videoSamples = []; // { data: Uint8Array, duration90k: number, isKey: boolean, cts90k: number }
      this.audioSamples = []; // { data: Uint8Array, durationSamples: number }
      this._lastVideoEnd90k = 0;
    }

    addVideoChunk(chunk, meta) {
      if (meta && meta.decoderConfig && meta.decoderConfig.description && !this.avcDescription) {
        this.avcDescription = new Uint8Array(meta.decoderConfig.description);
      }
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      const pts90k = Math.max(0, Math.round((chunk.timestamp / 1e6) * this.videoTimescale));
      const fallbackDur = Math.max(1, Math.round(this.videoTimescale / Math.max(1, this.fps)));
      const dur90k = chunk.duration && chunk.duration > 0
        ? Math.max(1, Math.round((chunk.duration / 1e6) * this.videoTimescale))
        : fallbackDur;
      this.videoSamples.push({
        data,
        pts90k,
        duration90k: dur90k,
        isKey: chunk.type === "key",
      });
    }

    addAudioChunk(chunk, meta) {
      if (meta && meta.decoderConfig && meta.decoderConfig.description && !this.audioDescription) {
        this.audioDescription = new Uint8Array(meta.decoderConfig.description);
      }
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      const durSamples = chunk.duration && chunk.duration > 0
        ? Math.max(1, Math.round((chunk.duration / 1e6) * this.audioSampleRate))
        : 1024;
      this.audioSamples.push({
        data,
        durationSamples: durSamples,
      });
    }

    finalizeBlob() {
      if (!this.avcDescription || this.videoSamples.length === 0) {
        throw new Error("No H.264 video frames or AVCC decoder config encoded.");
      }

      const ftyp = buildFtyp();

      // Compute exact per-frame decode durations from monotonic PTS when low-delay encoded
      const vDeltas = new Array(this.videoSamples.length);
      const defaultDelta = Math.max(1, Math.round(this.videoTimescale / Math.max(1, this.fps)));
      let totalVideo90k = 0;
      const keyIndices = [];
      for (let i = 0; i < this.videoSamples.length; i++) {
        if (this.videoSamples[i].isKey) keyIndices.push(i + 1);
        let d;
        if (i + 1 < this.videoSamples.length) {
          d = this.videoSamples[i + 1].pts90k - this.videoSamples[i].pts90k;
          if (d <= 0) d = this.videoSamples[i].duration90k || defaultDelta;
        } else {
          d = this.videoSamples[i].duration90k || defaultDelta;
        }
        vDeltas[i] = d;
        totalVideo90k += d;
      }
      if (keyIndices.length === 0) keyIndices.push(1);

      const videoDurationMovie = Math.round((totalVideo90k / this.videoTimescale) * this.movieTimescale);
      let audioDurationMovie = 0;
      let totalAudioSamples = 0;
      const hasAudio = this.audioSamples.length > 0;
      const aDeltas = hasAudio ? new Array(this.audioSamples.length) : [];
      if (hasAudio) {
        for (let i = 0; i < this.audioSamples.length; i++) {
          const ds = this.audioSamples[i].durationSamples;
          aDeltas[i] = ds;
          totalAudioSamples += ds;
        }
        audioDurationMovie = Math.round((totalAudioSamples / this.audioSampleRate) * this.movieTimescale);
      }
      const movieDuration = Math.max(videoDurationMovie, audioDurationMovie, 1);

      const vSizes = this.videoSamples.map(s => s.data.byteLength);
      const vStcoPlaceholder = buildStcoPlaceholder(this.videoSamples.length);
      const vStbl = box(
        "stbl",
        buildVideoStsd(this.width, this.height, this.avcDescription),
        buildStts(vDeltas),
        buildStss(keyIndices),
        buildStscSingle(),
        buildStsz(vSizes),
        vStcoPlaceholder
      );
      const vMinf = box("minf", fullBox("vmhd", 0, 1, zeros(8)), buildDinf(), vStbl);
      const vMdia = box("mdia", buildMdhd(this.videoTimescale, totalVideo90k), buildHdlr("vide", "JeetuVideoHandler"), vMinf);
      const vTrak = box("trak", buildTkhd(1, videoDurationMovie, this.width, this.height, false), vMdia);

      const moovChildren = [buildMvhd(this.movieTimescale, movieDuration, hasAudio ? 3 : 2), vTrak];
      let aSizes = null;
      if (hasAudio) {
        aSizes = this.audioSamples.map(s => s.data.byteLength);
        const aStbl = box(
          "stbl",
          buildAudioStsd(this.audioChannels, this.audioSampleRate, this.audioDescription, this.audioBitrate),
          buildStts(aDeltas),
          buildStscSingle(),
          buildStsz(aSizes),
          buildStcoPlaceholder(this.audioSamples.length)
        );
        const aMinf = box("minf", fullBox("smhd", 0, 0, zeros(4)), buildDinf(), aStbl);
        const aMdia = box("mdia", buildMdhd(this.audioSampleRate, totalAudioSamples), buildHdlr("soun", "JeetuSoundHandler"), aMinf);
        const aTrak = box("trak", buildTkhd(2, audioDurationMovie, 0, 0, true), aMdia);
        moovChildren.push(aTrak);
      }

      const moov = box("moov", ...moovChildren);
      const mdatHeaderPos = ftyp.byteLength + moov.byteLength;
      let cursor = mdatHeaderPos + 8;

      // Patch stco chunk offsets cleanly inside `moov`
      const findAndPatchStco = (offsets) => {
        const moovDv = new DataView(moov.buffer, moov.byteOffset, moov.byteLength);
        // Locate `stco` boxes sequentially matching expected entry count
        for (let i = 0; i <= moov.byteLength - 16; i++) {
          if (
            moov[i + 4] === 0x73 && // 's'
            moov[i + 5] === 0x74 && // 't'
            moov[i + 6] === 0x63 && // 'c'
            moov[i + 7] === 0x6f    // 'o'
          ) {
            const boxLen = moovDv.getUint32(i, false);
            const cnt = moovDv.getUint32(i + 12, false);
            if (boxLen === 16 + cnt * 4 && cnt === offsets.length && moovDv.getUint32(i + 16, false) === 0) {
              for (let k = 0; k < cnt; k++) {
                moovDv.setUint32(i + 16 + k * 4, offsets[k] >>> 0, false);
              }
              return true;
            }
          }
        }
        return false;
      };

      const vOffsets = new Uint32Array(this.videoSamples.length);
      let mdatBodySize = 0;
      for (let i = 0; i < this.videoSamples.length; i++) {
        vOffsets[i] = cursor;
        const len = this.videoSamples[i].data.byteLength;
        cursor += len;
        mdatBodySize += len;
      }
      if (!findAndPatchStco(vOffsets)) {
        throw new Error("Failed to patch video stco offsets.");
      }

      const aOffsets = hasAudio ? new Uint32Array(this.audioSamples.length) : null;
      if (hasAudio) {
        for (let i = 0; i < this.audioSamples.length; i++) {
          aOffsets[i] = cursor;
          const len = this.audioSamples[i].data.byteLength;
          cursor += len;
          mdatBodySize += len;
        }
        if (!findAndPatchStco(aOffsets)) {
          throw new Error("Failed to patch audio stco offsets.");
        }
      }

      if (cursor > 0xfffffffe) {
        throw new Error("Export exceeds 4GB standard 32-bit MP4 container limit.");
      }

      const mdatHead = new Uint8Array(8);
      new DataView(mdatHead.buffer).setUint32(0, (8 + mdatBodySize) >>> 0, false);
      mdatHead.set(TEXT_ENC.encode("mdat"), 4);

      const parts = [ftyp, moov, mdatHead];
      for (let i = 0; i < this.videoSamples.length; i++) parts.push(this.videoSamples[i].data);
      if (hasAudio) {
        for (let i = 0; i < this.audioSamples.length; i++) parts.push(this.audioSamples[i].data);
      }
      return new Blob(parts, { type: "video/mp4" });
    }
  }

  window.JeetuMP4Muxer = MP4Muxer;
})();
