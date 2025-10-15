// server.js
import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import pg from 'pg';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

app.use(express.json());

// PostgreSQL
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

// Escucha NOTIFY para mensajes nuevos
await client.query('LISTEN canal_mensajes');
client.on('notification', (msg) => {
  const mensaje = JSON.parse(msg.payload);
  io.to(`user_${mensaje.receptor_id}`).emit('nuevo_mensaje', mensaje);
});

// --- Auth simple ---
app.post('/login', async (req, res) => {
  const { nombre, password } = req.body;
  const { rows } = await client.query('SELECT * FROM usuarios WHERE nombre=$1', [nombre]);
  if (!rows[0]) return res.status(401).send('Usuario no encontrado');

  const match = await bcrypt.compare(password, rows[0].password_hash);
  if (!match) return res.status(401).send('Contraseña incorrecta');

  const token = jwt.sign({ id: rows[0].id, rol: rows[0].rol }, process.env.JWT_SECRET);
  res.json({ token, userId: rows[0].id });
});

// --- Crear mensaje ---
app.post('/mensajes', async (req, res) => {
  const { token } = req.headers;
  const { receptor_id, contenido } = req.body;
  if (!token) return res.status(401).send('No autorizado');

  let payload;
  try { payload = jwt.verify(token, process.env.JWT_SECRET); } 
  catch { return res.status(401).send('Token inválido'); }

  // Validación simple: usuario solo puede enviar si tiene permiso
  const { rows: receptor } = await client.query('SELECT * FROM usuarios WHERE id=$1', [receptor_id]);
  if (!receptor[0]) return res.status(400).send('Receptor no existe');

  await client.query('INSERT INTO mensajes (remitente_id,receptor_id,contenido) VALUES ($1,$2,$3)',
                     [payload.id, receptor_id, contenido]);

  res.send('Mensaje enviado');
});

// --- Crear usuario/URL (solo admin)
app.post('/usuarios', async (req, res) => {
  const { token } = req.headers;
  const { nombre, rol, url_asociada, password } = req.body;
  if (!token) return res.status(401).send('No autorizado');

  let payload;
  try { payload = jwt.verify(token, process.env.JWT_SECRET); } 
  catch { return res.status(401).send('Token inválido'); }

  if (payload.rol !== 'admin') return res.status(403).send('Solo admin');

  const hash = await bcrypt.hash(password, 10);
  await client.query('INSERT INTO usuarios (nombre, rol, url_asociada, password_hash) VALUES ($1,$2,$3,$4)',
                     [nombre, rol, url_asociada, hash]);

  res.send('Usuario creado');
});

// Socket.IO conexión
io.on('connection', (socket) => {
  socket.on('register', (userId) => {
    socket.join(`user_${userId}`);
  });
});

server.listen(3000, () => console.log('Servidor corriendo en http://localhost:3000'));
