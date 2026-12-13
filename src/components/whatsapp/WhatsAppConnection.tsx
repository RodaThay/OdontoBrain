"use client";

import Image from "next/image";
import { MessageCircle, QrCode, Send } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { OperationFeedback } from "@/components/ui/OperationsUi";
import { phoneField } from "@/lib/security/fields";

type Result = { state: "open" | "connecting" | "close"; instance: string; qr?: string | null; sent?: boolean };
type Action = { action: "status" | "disconnect" } | { action: "connect"; name?: string } | { action: "test"; phone: string; template: string };

export function WhatsAppConnection({ instance, connected, draftName, template, onStatus }: {
  instance: string;
  connected: boolean;
  draftName: string;
  template: string;
  onStatus: (result: Result, action: Action["action"]) => void;
}) {
  const [qr, setQr] = useState("");
  const [pairing, setPairing] = useState(false);
  const [testOpen, setTestOpen] = useState(false);
  const [phone, setPhone] = useState("");
  const [pending, setPending] = useState<Action["action"] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const inFlight = useRef<{ action: Action["action"]; controller: AbortController } | null>(null);

  const run = useCallback(async (action: Action) => {
    if (inFlight.current) {
      if (action.action === "status" || inFlight.current.action !== "status") return;
      inFlight.current.controller.abort();
    }
    const controller = new AbortController();
    inFlight.current = { action: action.action, controller };
    if (action.action !== "status") {
      setPending(action.action);
      setError("");
      setNotice("");
    }
    try {
      const response = await fetch("/api/whatsapp/instance", {
        method: "POST", signal: controller.signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify(action),
      });
      const result = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) throw new Error(result.error);
      const state = result as Result;
      onStatus(state, action.action);
      setError("");
      if (state.state === "open" || action.action === "disconnect") {
        setPairing(false);
        setQr("");
      } else if (action.action === "connect") {
        setPairing(true);
        setQr(state.qr ?? "");
      }
      if (action.action === "disconnect") {
        setTestOpen(false);
        setNotice("WhatsApp desconectado.");
      }
      if (state.sent) setNotice("Mensagem de teste aceita para envio.");
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Não foi possível verificar a instância.");
    } finally {
      if (inFlight.current?.controller === controller) inFlight.current = null;
      if (action.action !== "status") setPending(null);
    }
  }, [onStatus]);

  useEffect(() => {
    const timer = window.setTimeout(() => void run({ action: "status" }), 0);
    return () => window.clearTimeout(timer);
  }, [run]);

  useEffect(() => {
    if (!pairing) return;
    const timer = window.setInterval(() => void run({ action: "status" }), 4000);
    return () => window.clearInterval(timer);
  }, [pairing, run]);

  function connect() {
    void run({ action: "connect", name: draftName.trim() || undefined });
  }

  function test(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const number = phoneField.safeParse(phone);
    if (!number.success || !number.data || !template.trim()) {
      setError("Informe um telefone com DDD e selecione uma mensagem preenchida.");
      return;
    }
    if (window.confirm("Enviar agora a mensagem de teste para " + number.data + "?")) {
      void run({ action: "test", phone: number.data, template });
    }
  }

  return (
    <div className="space-y-3 rounded-lg border border-card-border bg-slate-50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <span aria-hidden="true" className={connected ? "size-2 rounded-full bg-emerald-500" : "size-2 rounded-full bg-amber-500"} />
          {connected ? "WhatsApp Conectado" : "Aguardando conexão"}
        </p>
        {instance && <span className="break-all text-xs text-slate-600">{instance}</span>}
      </div>
      {connected && <div className="flex flex-wrap gap-2">
        <button type="button" className="button-secondary" disabled={!!pending} aria-expanded={testOpen} onClick={() => setTestOpen(!testOpen)}>
          <Send size={16} strokeWidth={1.75} /> Enviar mensagem de teste
        </button>
        <button type="button" className="button-secondary text-slate-600" disabled={!!pending} onClick={() => {
          if (window.confirm("Desconectar este aparelho do OdontoBrain?")) void run({ action: "disconnect" });
        }}>Desconectar</button>
      </div>}
      {!connected && <button type="button" className="button-secondary" disabled={!!pending} onClick={connect}>
        <QrCode size={16} strokeWidth={1.75} />
        {pending === "connect" ? "Preparando QR Code…" : pairing ? "Gerar novo QR Code" : "Conectar WhatsApp (Gerar QR Code)"}
      </button>}
      {pairing && !connected && <div className="space-y-3 rounded-lg border border-card-border bg-card p-3">
        <p className="flex items-start gap-2 text-sm text-slate-700">
          <MessageCircle size={17} strokeWidth={1.75} className="mt-0.5 shrink-0 text-teal-800" />
          Abra o WhatsApp no celular da clínica, entre em Aparelhos conectados e toque em Conectar aparelho.
        </p>
        {qr ? <Image src={qr} alt="QR Code para conectar o WhatsApp da clínica" height={220} width={220}
          unoptimized className="mx-auto rounded-md bg-[#ffffff] p-2" /> : <p className="text-sm text-slate-600">O QR Code ainda não está disponível. Use Gerar novo QR Code para tentar novamente.</p>}
        <p className="text-xs text-slate-600" role="status">Verificando a conexão a cada 4 segundos.</p>
        <button type="button" className="button-secondary" onClick={() => { setPairing(false); setQr(""); }}>Fechar pareamento</button>
      </div>}
      {connected && testOpen && <form onSubmit={test} className="flex flex-wrap items-end gap-2">
        <label className="form-label min-w-40 flex-1">Telefone do teste<input className="field" type="tel" maxLength={32} required
          placeholder="DDD e número" value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
        <button type="submit" className="button-primary" disabled={!!pending}>{pending === "test" ? "Enviando…" : "Disparar teste"}</button>
        <p className="w-full text-xs text-slate-600">O teste usa a variação da prévia e conta no intervalo entre envios.</p>
      </form>}
      <OperationFeedback error={error} notice={notice} />
    </div>
  );
}
