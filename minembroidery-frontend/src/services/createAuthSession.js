// Small framework-independent session lifecycle. Generation rejects responses from older operations.
export function createAuthSession({
  storage,
  authApi,
  userApi,
  normalizeError,
  googleIdentity,
  normalizeGoogleError = normalizeError,
}) {
  let generation = 0;
  let googleBusy = false;
  let firebaseCleanups = 0;
  let snapshot = {
    status: "initializing",
    user: null,
    error: null,
    sessionId: 0,
  };

  const listeners = new Set();

  const publish = next => {
    snapshot = { ...snapshot, ...next };
    listeners.forEach(fn => fn());
  };

  const clear = error => {
    generation++;

    try {
      storage.removeToken();
    } catch {
      /* Cleanup memory even when browser storage fails. */
    }

    publish({
      status: "anonymous",
      user: null,
      error,
      sessionId: generation,
    });
  };

  async function hydrate(current) {
    try {
      const user = await userApi.getMe();

      if (current !== generation) return false;

      if (!user?.id) {
        throw new Error("Invalid profile response");
      }

      publish({
        status: "authenticated",
        user,
        error: null,
      });

      return true;
    } catch (error) {
      if (current !== generation) return false;

      const safe = normalizeError(error);

      if (safe.status === 401) {
        clear(safe);
      } else {
        publish({
          status: "error",
          user: null,
          error: safe,
        });
      }

      return false;
    }
  }

  async function cleanupFirebase() {
    firebaseCleanups++;

    try {
      await googleIdentity?.signOut();
    } catch {
      /* Firebase never restores Backend identity. */
    } finally {
      firebaseCleanups--;
    }
  }

  async function establish(exchange, normalize, google = false) {
    const current = ++generation;

    // A failed replacement login must never leave the previous token in storage.
    storage.removeToken();

    publish({
      status: "initializing",
      user: null,
      error: null,
      sessionId: current,
    });

    try {
      const result = await exchange(current);

      if (current !== generation) {
        if (google) {
          await cleanupFirebase();
        }

        return false;
      }

      if (
        typeof result?.accessToken !== "string" ||
        !result.accessToken.trim()
      ) {
        throw new Error("Invalid auth envelope");
      }

      storage.setToken(result.accessToken);

      const authenticated = await hydrate(current);

      if (!authenticated && google) {
        await cleanupFirebase();
      }

      return authenticated;
    } catch (error) {

      if (google) {
        await cleanupFirebase();
      }

      if (current === generation) {
        storage.removeToken();

        publish({
          status: "anonymous",
          user: null,
          error: normalize(error),
        });
      }

      return false;
    }
  }

  return {
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    getSnapshot() {
      return snapshot;
    },

    async initialize() {
      storage.clearLegacy();

      const current = ++generation;

      publish({
        status: "initializing",
        user: null,
        error: null,
        sessionId: current,
      });

      if (!storage.getToken()) {
        publish({
          status: "anonymous",
        });

        return false;
      }

      return hydrate(current);
    },

    login(credentials) {
      return establish(
        () => authApi.login(credentials),
        normalizeError
      );
    },

    async loginGoogle() {
      // Hold this lock through popup, exchange and cleanup;
      // a late failure cannot sign out a newer Google attempt.
      if (googleBusy || firebaseCleanups) {
        return false;
      }

      googleBusy = true;

      try {
        return await establish(
          async current => {
            const idToken = await googleIdentity.signIn();

            if (current !== generation) {
              return null;
            }

            return authApi.firebaseLogin({ idToken });
          },
          normalizeGoogleError,
          true
        );
      } finally {
        googleBusy = false;
      }
    },

    async logout() {
      const current = ++generation;

      // Hide protected content/cart immediately,
      // but keep token until the logout request is sent.
      publish({
        status: "initializing",
        user: null,
        error: null,
        sessionId: current,
      });

      let warning = null;

      try {
        if (storage.getToken()) {
          await authApi.logout();
        }
      } catch (error) {
        const safe = normalizeError(error);

        if (safe.status !== 401) {
          warning = {
            ...safe,
            code: "LOGOUT_UNCONFIRMED",
            message:
              "Đã đăng xuất trên trình duyệt; chưa xác nhận thu hồi phiên trên máy chủ.",
          };
        }
      } finally {
        if (current === generation) {
          clear(warning);
          await cleanupFirebase();
        }
      }
    },

    clearLocalSession() {
      clear(null);
    },

    async updateUser(fields) {
      // PATCH /users/me and refresh the published user from the response.
      // Does not touch the token, generation, or cart identity.
      const updated = await userApi.updateMe(fields);

      if (!updated?.id) {
        throw new Error("Invalid profile response");
      }

      publish({
        user: updated,
      });

      return updated;
    },

    unauthorized() {
      if (snapshot.status === "authenticated") {
        clear({
          code: "SESSION_EXPIRED",
          message:
            "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
          fieldErrors: {},
        });
      }
    },

    dispose() {
      generation++;
    },
  };
}
