// A single transport owns all playback, including sequential comparisons.
class ListeningRoom {
  constructor(display, report, tick) {
    this.display = display;
    this.report = report;
    this.tick = tick;
    this.buffers = new Map();
    this.job = null;
    this.context = null;
  }

  async decode(track) {
    const { src } = track;
    if (!this.buffers.has(src)) {
      const request = fetch(src).then(async response => {
        if (!response.ok) throw new Error('Audio HTTP ' + response.status);
        const clip = await this.context.decodeAudioData(await response.arrayBuffer());
        if (Math.abs(clip.duration - track.duration) > 0.002) throw new Error('Audio duration mismatch');
        return clip;
      });
      this.buffers.set(src, request);
      request.catch(() => this.buffers.delete(src));
    }
    return this.buffers.get(src);
  }

  position() {
    const current = this.job;
    if (!current?.source) return null;
    return Math.max(current.offset, Math.min(current.end, this.context.currentTime - current.zero));
  }

  stop() {
    const active = this.job;
    this.job = null;
    if (!active) return;
    cancelAnimationFrame(active.frame);
    clearTimeout(active.timer);
    if (active.source) {
      active.source.onended = null;
      active.source.stop();
      active.source.disconnect();
      active.volume.disconnect();
    }
    this.display(null);
  }

  async play(id, playlist, loop, seek = null) {
    this.stop();
    const job = { id, playlist, loop, part:0, source:null, loading:true };
    this.job = job;
    this.display(job);
    try {
      // Resume on the actual click, before any asynchronous download.
      this.context ??= new AudioContext();
      const ready = this.context.resume();
      const decoded = await Promise.all(playlist.map(item => this.decode(item.track)));
      await ready;
      if (this.job !== job) return;
      job.decoded = decoded;
      this.startPart(job, seek);
    } catch (error) {
      if (this.job !== job) return;
      this.stop();
      this.report(error);
    }
  }

  startPart(job, seek) {
    if (this.job !== job) return;
    const ctx = this.context;
    const item = job.playlist[job.part];
    const source = ctx.createBufferSource();
    const volume = ctx.createGain();
    source.buffer = job.decoded[job.part];
    source.connect(volume).connect(ctx.destination);
    const offset = seek ?? item.start;
    const end = Math.min(item.end, source.buffer.duration);
    const length = end - offset;
    if (length <= 0) {
      this.stop();
      throw new RangeError("The selected audio interval is empty.");
    }
    const when = ctx.currentTime + .012;
    // Taper the cut edges of a short excerpt to avoid a click.
    const ramp = Math.min(.004, length / 3);
    if (offset > 0) {
      volume.gain.setValueAtTime(0, when);
      volume.gain.linearRampToValueAtTime(1, when + ramp);
    }
    if (end < source.buffer.duration) {
      volume.gain.setValueAtTime(1, when + length - ramp);
      volume.gain.linearRampToValueAtTime(0, when + length);
    }
    Object.assign(job, {source, volume, loading:false, offset, end, zero:when - offset});
    source.onended = () => {
      if (this.job !== job || job.source !== source) return;
      cancelAnimationFrame(job.frame);
      source.disconnect();
      volume.disconnect();
      job.source = null;
      const next = job.part + 1;
      if (next === job.playlist.length && !job.loop()) {
        this.stop();
        return;
      }
      job.timer = setTimeout(() => {
        job.part = next % job.playlist.length;
        this.startPart(job, null);
      }, 245);
    };
    source.start(when, offset, length);
    this.display(job);
    const advance = () => {
      if (this.job !== job || job.source !== source) return;
      this.tick(job, this.position());
      job.frame = requestAnimationFrame(advance);
    };
    advance();
  }
}
