import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { loadConnection, saveConnection, type Connection } from './api';

interface SessionValue {
  ready: boolean;
  connection: Connection | null;
  connect: (c: Connection) => Promise<void>;
  disconnect: () => Promise<void>;
}

const SessionContext = createContext<SessionValue>({ ready: false, connection: null, connect: async () => {}, disconnect: async () => {} });

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [connection, setConnection] = useState<Connection | null>(null);

  useEffect(() => {
    loadConnection().then((c) => {
      setConnection(c);
      setReady(true);
    });
  }, []);

  const connect = useCallback(async (c: Connection) => {
    await saveConnection(c);
    setConnection(c);
  }, []);
  const disconnect = useCallback(async () => {
    await saveConnection(null);
    setConnection(null);
  }, []);

  return <SessionContext.Provider value={{ ready, connection, connect, disconnect }}>{children}</SessionContext.Provider>;
}

export const useSession = () => useContext(SessionContext);
