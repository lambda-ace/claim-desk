import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Pagination } from "./Pagination";

describe("Pagination", () => {
  it("moves between pages and reports the new offset", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <Pagination offset={10} limit={10} total={25} onChange={onChange} />,
    );

    expect(screen.getByText("Showing 11–20 of 25")).toBeInTheDocument();
    expect(screen.getByText("Page 2 of 3")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(onChange).toHaveBeenCalledWith(20);

    await user.click(screen.getByRole("button", { name: "Previous" }));
    expect(onChange).toHaveBeenCalledWith(0);
  });

  it("disables navigation at the first and last pages", () => {
    const { rerender } = render(
      <Pagination offset={0} limit={10} total={25} onChange={vi.fn()} />,
    );

    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();

    rerender(
      <Pagination offset={20} limit={10} total={25} onChange={vi.fn()} />,
    );
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });
});
