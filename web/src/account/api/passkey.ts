// The browser's part of a passkey. The server speaks JSON with base64url, the browser wants bytes.

import { AccountError } from "./error";

interface Descriptor {
  type: "public-key";
  id: string;
  transports?: string[];
}

export interface CreateOptions {
  rp: { id: string; name: string };
  user: { id: string; name: string; displayName: string };
  challenge: string;
  pubKeyCredParams: { type: "public-key"; alg: number }[];
  timeout: number;
  excludeCredentials: Descriptor[];
  authenticatorSelection: AuthenticatorSelectionCriteria;
  attestation: AttestationConveyancePreference;
}

export interface GetOptions {
  challenge: string;
  timeout: number;
  rpId: string;
  allowCredentials: Descriptor[];
  userVerification: UserVerificationRequirement;
}

export function toBytes(text: string): Uint8Array<ArrayBuffer> {
  const plain = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(plain, (c) => c.charCodeAt(0));
}

export function toText(bytes: ArrayBuffer): string {
  let plain = "";
  for (const b of new Uint8Array(bytes)) plain += String.fromCharCode(b);
  return btoa(plain).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const descriptors = (list: Descriptor[]): PublicKeyCredentialDescriptor[] =>
  list.map((d) => ({ type: d.type, id: toBytes(d.id), transports: d.transports as AuthenticatorTransport[] | undefined }));

export function passkeysWork(): boolean {
  return typeof window !== "undefined" && window.isSecureContext && typeof PublicKeyCredential === "function";
}

export async function create(o: CreateOptions): Promise<{ id: string }> {
  const made = await ask(() =>
    navigator.credentials.create({
      publicKey: {
        ...o,
        challenge: toBytes(o.challenge),
        user: { ...o.user, id: toBytes(o.user.id) },
        excludeCredentials: descriptors(o.excludeCredentials),
      },
    }),
  );
  const r = made.response as AuthenticatorAttestationResponse;
  return {
    ...common(made),
    response: {
      clientDataJSON: toText(r.clientDataJSON),
      attestationObject: toText(r.attestationObject),
      transports: r.getTransports?.() ?? [],
    },
  } as { id: string };
}

export async function get(o: GetOptions, signal?: AbortSignal): Promise<{ id: string }> {
  const found = await ask(() =>
    navigator.credentials.get({
      signal,
      publicKey: { ...o, challenge: toBytes(o.challenge), allowCredentials: descriptors(o.allowCredentials) },
    }),
  );
  const r = found.response as AuthenticatorAssertionResponse;
  return {
    ...common(found),
    response: {
      clientDataJSON: toText(r.clientDataJSON),
      authenticatorData: toText(r.authenticatorData),
      signature: toText(r.signature),
      userHandle: r.userHandle ? toText(r.userHandle) : null,
    },
  } as { id: string };
}

/** Tells the password manager that this passkey opens nothing any more, so it stops offering it. */
export async function forgetPasskey(rpId: string, credentialId: string): Promise<void> {
  const manager = PublicKeyCredential as unknown as {
    signalUnknownCredential?: (o: { rpId: string; credentialId: string }) => Promise<void>;
  };
  await manager.signalUnknownCredential?.({ rpId, credentialId }).catch(() => {});
}

const common = (c: PublicKeyCredential) => ({ id: c.id, rawId: toText(c.rawId), type: c.type, clientExtensionResults: {} });

async function ask(prompt: () => Promise<Credential | null>): Promise<PublicKeyCredential> {
  if (!passkeysWork()) throw new AccountError("unsupported", "This browser cannot use passkeys here.");
  try {
    const credential = await prompt();
    if (credential) return credential as PublicKeyCredential;
  } catch (e) {
    const name = e instanceof DOMException ? e.name : "";
    if (name === "InvalidStateError") throw new AccountError("already", "This device has a passkey for this account already.");
    if (name === "SecurityError" || name === "NotSupportedError" || name === "ConstraintError") {
      throw new AccountError("unsupported", "This device cannot use a passkey here.", { detail: name });
    }
    if (name !== "NotAllowedError" && name !== "AbortError") throw e;
  }
  throw new AccountError("cancelled", "No passkey was used.");
}
