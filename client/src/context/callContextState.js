import {
  createContext,
  useContext,
} from "react";

export const CallContext =
  createContext(null);

export function useCallContext() {
  const context =
    useContext(
      CallContext
    );

  if (!context) {
    throw new Error(
      "useCallContext must be used inside a CallProvider"
    );
  }

  return context;
}
