import { render, screen } from "@testing-library/react";

import App from "./App";
import { strings as S } from "./constants/strings";

test("renders the login screen", () => {
  render(<App />);
  expect(screen.getByText(S.login.loginButton)).toBeInTheDocument();
});
