
const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000/api";

export async function api(
  path,
  { method = "GET", body, token, headers = {} } = {},
) {
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  const data = await response
    .json()
    .catch(() => ({ error: "Unexpected server response" }));

  if (!response.ok) {
    throw new Error(data.error || "Request failed");
  }

  return data;
}
