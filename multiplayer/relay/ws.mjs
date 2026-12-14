// Minimal WebSocket server side (RFC 6455) for the development relay: text
// frames up to a size limit, ping/pong and close. No extensions, no
// fragmentation beyond rejecting it, no dependencies.
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

export function accept(req, socket, maxBytes, head) {
  const key = req.headers['sec-websocket-key'];
  if (req.headers.upgrade?.toLowerCase() !== 'websocket' || !key) {
    socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
    return null;
  }
  const digest = createHash('sha1').update(key + GUID).digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${digest}\r\n\r\n`,
  );
  socket.setNoDelay(true);
  const connection = new Connection(socket, maxBytes);
  // Bytes that arrived with the handshake belong to the first frames.
  if (head?.length) setImmediate(() => connection.read(head)); // after listeners attach
  return connection;
}

class Connection extends EventEmitter {
  constructor(socket, maxBytes) {
    super();
    this.socket = socket;
    this.maxBytes = maxBytes;
    this.buffer = Buffer.alloc(0);
    this.open = true;
    this.bytesIn = 0;
    this.bytesOut = 0;
    socket.on('data', (chunk) => this.read(chunk));
    socket.on('close', () => this.closed());
    socket.on('error', () => this.closed());
  }
  read(chunk) {
    this.bytesIn += chunk.length;
    this.buffer = Buffer.concat([this.buffer, chunk]);
    while (this.buffer.length >= 2) {
      const b0 = this.buffer[0],
        b1 = this.buffer[1];
      const fin = b0 & 0x80,
        op = b0 & 0x0f,
        masked = b1 & 0x80;
      let len = b1 & 0x7f,
        at = 2;
      if (len === 126) {
        if (this.buffer.length < 4) return;
        len = this.buffer.readUInt16BE(2);
        at = 4;
      } else if (len === 127) return this.close(1009); // never needed for 1 KB messages
      // Client frames must be masked and unfragmented; oversized frames close.
      if (!masked || !fin) return this.close(1002);
      if (len > this.maxBytes) {
        this.emit('oversize');
        return this.close(1009);
      }
      if (this.buffer.length < at + 4 + len) return;
      const mask = this.buffer.subarray(at, at + 4);
      const data = Buffer.from(this.buffer.subarray(at + 4, at + 4 + len));
      for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
      this.buffer = this.buffer.subarray(at + 4 + len);
      if (op === 0x1) this.emit('message', data.toString('utf8'));
      else if (op === 0x8) return this.close(1000);
      else if (op === 0x9) this.frame(0xa, data);
      else if (op !== 0xa) return this.close(1003);
    }
  }
  frame(op, data) {
    if (!this.open) return;
    const len = data.length;
    const head = len < 126 ? Buffer.from([0x80 | op, len]) : Buffer.from([0x80 | op, 126, len >> 8, len & 255]);
    this.bytesOut += head.length + len;
    this.socket.write(Buffer.concat([head, data]));
  }
  send(text) {
    this.frame(0x1, Buffer.from(text, 'utf8'));
  }
  close(code = 1000) {
    if (!this.open) return;
    const payload = Buffer.from([code >> 8, code & 255]);
    this.frame(0x8, payload);
    this.open = false;
    this.socket.end();
    this.emit('close');
  }
  // Abrupt disconnect: the socket vanished without a close frame.
  closed() {
    if (!this.open) return;
    this.open = false;
    this.socket.destroy();
    this.emit('close');
  }
}
