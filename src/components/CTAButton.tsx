"use client";

import { useState } from "react";
import { ButtonHTMLAttributes } from "react";

/**
 * RiffCTA visual pattern — white bg + green shadow at rest, green bg on hover.
 * Use for in-context page and card actions (club page, riff page, editor).
 * For riff-specific actions (join, start/continue writing), use RiffCTAButton instead.
 */
export default function CTAButton({
  children,
  disabled,
  loading = false,
  style,
  accentColor = "#00FF66",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  accentColor?: string;
  loading?: boolean;
}) {
  const [isHovered, setIsHovered] = useState(false);
  const [isPressed, setIsPressed] = useState(false);
  const isDisabled = disabled || loading;
  const showPressed = isPressed || loading;

  return (
    <button
      {...props}
      disabled={isDisabled}
      onMouseEnter={(e) => {
        if (!isDisabled) setIsHovered(true);
        props.onMouseEnter?.(e);
      }}
      onMouseLeave={(e) => {
        if (!isDisabled) setIsHovered(false);
        setIsPressed(false);
        props.onMouseLeave?.(e);
      }}
      onPointerDown={(e) => {
        if (!isDisabled && (e.pointerType !== "mouse" || e.button === 0)) {
          setIsPressed(true);
        }
        props.onPointerDown?.(e);
      }}
      onPointerUp={(e) => {
        setIsPressed(false);
        props.onPointerUp?.(e);
      }}
      onPointerCancel={(e) => {
        setIsPressed(false);
        props.onPointerCancel?.(e);
      }}
      style={{
        border: "2px solid #000000",
        padding: "12px 48px",
        fontFamily: "var(--font-dm-sans)",
        fontSize: "16px",
        fontWeight: 300,
        lineHeight: "normal",
        color: "#000000",
        cursor: isDisabled ? "not-allowed" : "pointer",
        transition: "transform 0.08s ease, box-shadow 0.08s ease",
        whiteSpace: "nowrap" as const,
        ...style,
        backgroundColor:
          isHovered || showPressed
            ? accentColor
            : (style?.backgroundColor ?? "#FFFFFF"),
        boxShadow: showPressed
          ? "4px 4px 0px 0px #000000"
          : isHovered
            ? "8px 8px 0px 0px #000000"
            : (style?.boxShadow ?? `8px 8px 0px 0px ${accentColor}`),
        transform: showPressed ? "translate(4px, 4px)" : "translate(0, 0)",
        opacity: loading ? 0.85 : style?.opacity,
      }}
    >
      {children}
    </button>
  );
}
