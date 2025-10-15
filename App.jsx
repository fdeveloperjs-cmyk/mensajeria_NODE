// App.jsx
import { useState, useEffect } from 'react';
import io from 'socket.io-client';
import axios from 'axios';

const socket = io('http://localhost:3000');

function App() {
  const [token, setToken] = useState('');
  const [userId, setUserId] = useState(null);
  const [mensaje, setMensaje] = useState('');
  const [receptorId, setReceptorId] = useState('');
  const [mensajes, setMensajes] = useState([]);

  // Registrar socket
  useEffect(() => {
    if (userId) socket.emit('register', userId);

    socket.on('nuevo_mensaje', (msg) => {
      setMensajes(prev => [...prev, msg]);
    });
  }, [userId]);

  const login = async () => {
    const res = await axios.post('http://localhost:3000/login', { nombre: 'admin', password: 'admin' });
    setToken(res.data.token);
    setUserId(res.data.userId);
  };

  const enviar = async () => {
    await axios.post('http://localhost:3000/mensajes', { receptor_id: receptorId, contenido: mensaje },
                     { headers: { token } });
    setMensaje('');
  };

  return (
    <div>
      <button onClick={login}>Login admin</button>
      <div>
        <input placeholder="Receptor ID" value={receptorId} onChange={e=>setReceptorId(e.target.value)} />
        <textarea placeholder="Mensaje" value={mensaje} onChange={e=>setMensaje(e.target.value)} />
        <button onClick={enviar}>Enviar</button>
      </div>
      <ul>
        {mensajes.map(m => <li key={m.id}>{m.contenido} (de {m.remitente_id})</li>)}
      </ul>
    </div>
  );
}

export default App;
