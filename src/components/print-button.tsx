"use client";
import { Printer } from "lucide-react";
export const PrintButton = ({ children }: { children: React.ReactNode }) => <button type="button" className="btn btn-main" onClick={() => window.print()}><Printer aria-hidden className="size-5" />{children}</button>;
