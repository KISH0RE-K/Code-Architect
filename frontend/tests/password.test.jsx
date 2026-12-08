import React from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { vi, beforeEach, test, expect, describe } from "vitest";

const notify = vi.fn();
const setUser = vi.fn();
vi.mock("../src/context/AppContext", () => ({ useApp: () => ({ notify, setUser, user:{name:"a",email:"a@b.c"}, clearLimitNotice:vi.fn(), logout:vi.fn() }) }));
vi.mock("../src/services/api", () => ({
  authApi: { oauthProviders: vi.fn().mockResolvedValue({}), login: vi.fn(), register: vi.fn(), resetPassword: vi.fn(), oauthStartUrl: ()=>"" },
  profileApi: { get: vi.fn().mockResolvedValue({name:"A",email:"a@b.c"}), changePassword: vi.fn(), update: vi.fn() },
  credentialApi: { status: vi.fn().mockResolvedValue({}) },
}));
vi.mock("../src/components/AccountExtras", () => ({ TwoFactorSettings:()=>null, AlertSettings:()=>null, AiUsageCard:()=>null, LinkedAccounts:()=>null }));
vi.mock("../src/components/TwoFactorForm", () => ({ default:()=>null }));

import Auth from "../src/pages/Auth";
import Settings from "../src/pages/Settings";
import { ResetPassword } from "../src/pages/AccountRecovery";
import { authApi, profileApi } from "../src/services/api";

beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); });
const wrap = (ui, url="/") => render(<MemoryRouter initialEntries={[url]}>{ui}</MemoryRouter>);

describe("Task 1 – Login / Register", () => {
  test("login: exactly one eye button, toggles type, auth still works", async () => {
    const u = userEvent.setup();
    wrap(<Auth />);
    const pw = screen.getByPlaceholderText("Enter your password");
    expect(pw).toHaveAttribute("type","password");
    expect(screen.getAllByRole("button",{name:/show password/i})).toHaveLength(1);
    expect(document.querySelectorAll(".password-field svg")).toHaveLength(1);
    await u.type(pw,"Secret123");
    await u.click(screen.getByRole("button",{name:/show password/i}));
    expect(pw).toHaveAttribute("type","text");
    expect(pw).toHaveValue("Secret123");
    await u.click(screen.getByRole("button",{name:/hide password/i}));
    expect(pw).toHaveAttribute("type","password");
    // login still submits
    authApi.login.mockResolvedValue({ token:"tok" });
    await u.type(screen.getByPlaceholderText("Enter your email"),"x@y.com");
    await u.click(screen.getByRole("button",{name:/^login/i}));
    await waitFor(()=>expect(authApi.login).toHaveBeenCalledWith({email:"x@y.com",password:"Secret123"}));
    expect(localStorage.getItem("ca_token")).toBe("tok");
  });

  test("register: one eye per password field, independent, validation + submit intact", async () => {
    const u = userEvent.setup();
    wrap(<Auth register />);
    const pw = screen.getByPlaceholderText(/at least 8 characters/i);
    const cf = screen.getByPlaceholderText("Confirm your password");
    expect(document.querySelectorAll(".password-field svg")).toHaveLength(2);
    await u.click(screen.getByRole("button",{name:/show password$/i}));
    expect(pw).toHaveAttribute("type","text");
    expect(cf).toHaveAttribute("type","password");
    await u.click(screen.getByRole("button",{name:/show confirm password/i}));
    expect(cf).toHaveAttribute("type","text");
    await u.click(screen.getByRole("button",{name:/hide password/i}));
    expect(pw).toHaveAttribute("type","password");
    expect(cf).toHaveAttribute("type","text");

    await u.type(screen.getByPlaceholderText("Enter your full name"),"Ann");
    await u.type(screen.getByPlaceholderText("Enter your email"),"a@b.com");
    await u.type(pw,"Passw0rdOK"); await u.type(cf,"Different1");
    await u.click(screen.getByRole("button",{name:/sign up/i}));
    expect(notify).toHaveBeenCalledWith("Passwords do not match.","error");
    expect(authApi.register).not.toHaveBeenCalled();
    await u.clear(cf); await u.type(cf,"Passw0rdOK");
    authApi.register.mockResolvedValue({message:"ok"});
    await u.click(screen.getByRole("button",{name:/sign up/i}));
    await waitFor(()=>expect(authApi.register).toHaveBeenCalledWith({name:"Ann",email:"a@b.com",password:"Passw0rdOK"}));
  });

  test("reset-password page: one icon per field", async () => {
    wrap(<ResetPassword />, "/reset-password?token=abc");
    expect(document.querySelectorAll(".password-field svg")).toHaveLength(2);
  });
});

describe("Task 2 – Change password", () => {
  async function open() {
    const u = userEvent.setup();
    wrap(<Settings />);
    await screen.findByText("Change password", {selector:"h2"});
    const form = document.querySelector(".password-card");
    const inputs = form.querySelectorAll("input");
    return { u, form, cur:inputs[0], nw:inputs[1], cf:inputs[2] };
  }

  test("each icon controls only its own field", async () => {
    const { u, form, cur, nw, cf } = await open();
    expect(form.querySelectorAll(".credential-input-wrap button")).toHaveLength(3);
    const types = () => [cur,nw,cf].map(i=>i.type);
    expect(types()).toEqual(["password","password","password"]);
    await u.click(within(form).getByRole("button",{name:/show new password/i}));
    expect(types()).toEqual(["password","text","password"]);
    await u.click(within(form).getByRole("button",{name:/show confirm new password/i}));
    expect(types()).toEqual(["password","text","text"]);
    await u.click(within(form).getByRole("button",{name:/hide new password/i}));
    expect(types()).toEqual(["password","password","text"]);
    await u.click(within(form).getByRole("button",{name:/show current password/i}));
    expect(types()).toEqual(["text","password","text"]);
  });

  test("validation blocks bad input", async () => {
    const { u, cur, nw, cf, form } = await open();
    const submit = within(form).getByRole("button",{name:/update password/i});
    await u.click(submit); expect(notify).toHaveBeenLastCalledWith("Enter your current password.","warning");
    await u.type(cur,"OldPass123");
    await u.type(nw,"short1"); await u.click(submit);
    expect(notify).toHaveBeenLastCalledWith("Password must be at least 8 characters.","warning");
    await u.clear(nw); await u.type(nw,"onlyletters"); await u.click(submit);
    expect(notify).toHaveBeenLastCalledWith("Password must include a letter and a number.","warning");
    await u.clear(nw); await u.type(nw,"NewPass123"); await u.type(cf,"NewPass124"); await u.click(submit);
    expect(notify).toHaveBeenLastCalledWith("New passwords do not match.","error");
    await u.clear(nw); await u.type(nw,"OldPass123"); await u.clear(cf); await u.type(cf,"OldPass123"); await u.click(submit);
    expect(notify).toHaveBeenLastCalledWith("New password must be different from the current password.","warning");
    expect(profileApi.changePassword).not.toHaveBeenCalled();
  });

  test("successful change calls API, stores new token, clears form, keeps toggles usable", async () => {
    const { u, cur, nw, cf, form } = await open();
    profileApi.changePassword.mockResolvedValue({ token:"fresh", message:"Password changed." });
    await u.type(cur,"OldPass123"); await u.type(nw,"NewPass123"); await u.type(cf,"NewPass123");
    await u.click(within(form).getByRole("button",{name:/update password/i}));
    await waitFor(()=>expect(profileApi.changePassword).toHaveBeenCalledWith({currentPassword:"OldPass123",newPassword:"NewPass123"}));
    await waitFor(()=>expect(localStorage.getItem("ca_token")).toBe("fresh"));
    expect(notify).toHaveBeenLastCalledWith("Password changed.","success");
    expect([cur,nw,cf].map(i=>i.value)).toEqual(["","",""]);
  });

  test("server error (wrong current password) is surfaced", async () => {
    const { u, cur, nw, cf, form } = await open();
    profileApi.changePassword.mockRejectedValue({ response:{ data:{ message:"Current password is incorrect" } } });
    await u.type(cur,"Wrong1234"); await u.type(nw,"NewPass123"); await u.type(cf,"NewPass123");
    await u.click(within(form).getByRole("button",{name:/update password/i}));
    await waitFor(()=>expect(notify).toHaveBeenLastCalledWith("Current password is incorrect","error"));
    expect(nw.value).toBe("NewPass123"); // form kept so user can retry
  });
});
