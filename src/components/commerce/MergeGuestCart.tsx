"use client";
import { useEffect, useRef } from "react";
import { mergeCartNow } from "@/app/[locale]/cart/actions";

/** Cookies can only be written from an action, so the merge runs right after the page loads. */
export function MergeGuestCart() {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    void mergeCartNow();
  }, []);
  return null;
}
