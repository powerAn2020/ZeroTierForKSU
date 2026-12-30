import { exec, spawn, moduleInfo } from 'kernelsu';

export class KsuApi {
  private static debug = false;

  private static ztPath = "/data/adb/zerotier";
  static setDebug(enabled: boolean) {
    this.debug = enabled;
    if (enabled) {
      console.log("[KSU] Debug mode enabled");
    }
  }

  static getDebug(): boolean {
    return this.debug;
  }

  static async getModuleInfo(): Promise<any> {
    try {
      // @ts-ignore
      if (typeof ksu !== 'undefined') {
        let info = await moduleInfo();
        if (typeof info === 'string') {
          try {
            info = JSON.parse(info);
          } catch (e) {
            console.error("[KSU] Failed to parse module info JSON", e);
          }
        }
        if (this.debug) console.log("[KSU] Module Info:", info);
        return info;
      } else {
        if (import.meta.env.DEV) {
          const { KsuApiMock } = await import('./ksu.mock');
          return KsuApiMock.getModuleInfo();
        }
        return {};
      }
    } catch (e) {
      console.error("[KSU] Failed to get module info", e);
      return {};
    }
  }

  private static execViaSpawn(
    cmd: string,
    timeoutMs: number = 35000,
  ): Promise<{ errno: number; stdout: string; stderr: string }> {
    return new Promise((resolve, reject) => {
      const stdoutLines: string[] = [];
      const stderrLines: string[] = [];
      let spawnErrorMsg = "";
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | undefined;

      const finish = (fn: () => void) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        fn();
      };

      timer = setTimeout(() => {
        finish(() =>
          resolve({
            errno: 124,
            stdout: stdoutLines.join("\n"),
            stderr:
              stderrLines.join("\n") ||
              spawnErrorMsg ||
              `Command timed out after ${Math.round(timeoutMs / 1000)}s`,
          }),
        );
      }, timeoutMs);

      try {
        const child: any = spawn(cmd, []);
        if (!child) {
          finish(() => resolve({ errno: 0, stdout: "", stderr: "" }));
          return;
        }

        child.stdout?.on("data", (data: string) => {
          stdoutLines.push(String(data));
        });

        child.stderr?.on("data", (data: string) => {
          stderrLines.push(String(data));
        });

        child.on("error", (err: any) => {
          if (err?.message) {
            spawnErrorMsg = String(err.message);
          }
          if (err && typeof err.exitCode !== "number") {
            finish(() =>
              reject(err instanceof Error ? err : new Error(String(err))),
            );
          }
        });

        child.on("exit", (code: number) => {
          const errno = typeof code === "number" ? code : 1;
          const stdout = stdoutLines.join("\n");
          const stderr = stderrLines.join("\n") || spawnErrorMsg;
          finish(() => resolve({ errno, stdout, stderr }));
        });
      } catch (error) {
        finish(() => reject(error));
      }
    });
  }

  static async exec(cmd: string): Promise<string> {
    try {
      // @ts-ignore
      if (typeof ksu !== 'undefined') {
        if (this.debug) console.log(`[KSU] >>> Executing: ${cmd}`);
        const hasSpawn = typeof (globalThis as any).ksu?.spawn === 'function';
        let result: { errno: number; stdout: string; stderr: string };
        if (hasSpawn) {
          result = await this.execViaSpawn(cmd);
        } else {
          await new Promise((r) => setTimeout(r, 0));
          result = await exec(cmd);
        }
        const { errno, stdout, stderr } = result;
        if (errno === 0) {
          if (this.debug) console.log(`[KSU] <<< Output (${cmd}):`, stdout);
          return stdout;
        } else {
          // Handle specific case where service is stopped and api.sh returns "{}" on stderr
          // or curl connection refused (errno 7) when service is stopped/stopping
          if (
            (stderr && (stderr.trim() === "{}" || stderr.includes("{}"))) ||
            (cmd.includes("local status") && (errno === 7 || errno === 1))
          ) {
            if (this.debug) console.log(`[KSU] <<< Service Stopped ({})`);
            return "{}";
          }
          console.error(`[KSU] Command failed: ${cmd}`, stderr);
          throw new Error(stderr || `Command failed with errno ${errno}`);
        }
      } else {
        if (import.meta.env.DEV) {
          if (this.debug) console.log(`[Mock] >>> Executing: ${cmd}`);
          const { KsuApiMock } = await import('./ksu.mock');
          const res = await KsuApiMock.exec(cmd);
          if (this.debug) console.log(`[Mock] <<< Output (${cmd}):`, res);
          return res;
        }
        return "";
      }
    } catch (error) {
      console.error(`[KSU] Error executing ${cmd}:`, error);
      throw error;
    }
  }


  static async spawn(cmd: string, args: string[]): Promise<any> {
    try {
      // @ts-ignore
      if (typeof ksu !== 'undefined') {
        if (this.debug) console.log(`[KSU] >>> Spawning: ${cmd} ${args.join(' ')}`);
        // @ts-ignore
        const child = spawn(cmd, args);
        return child;
      } else {
        if (import.meta.env.DEV) {
          if (this.debug) console.log(`[Mock] >>> Spawning: ${cmd} ${args.join(' ')}`);
          const { KsuApiMock } = await import('./ksu.mock');
          return KsuApiMock.spawn(cmd, args);
        }
        return null;
      }
    } catch (error) {
      console.error(`[KSU] Error spawning ${cmd}:`, error);
      throw error;
    }
  }

  static async spawnAsync(cmd: string, args: string[], timeout: number = 5000): Promise<string> {
    return new Promise((resolve, reject) => {
      const stdoutLines: string[] = [];
      const stderrLines: string[] = [];
      let spawnErrorMsg = "";
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | undefined;

      const finish = (result: string, isError: boolean) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        if (isError) reject(new Error(result));
        else resolve(result);
      };

      this.spawn(cmd, args).then((child) => {
        if (!child) {
          finish("", false);
          return;
        }

        timer = setTimeout(() => {
          if (child.kill) child.kill();
          finish(`Command timeout: ${cmd} ${args.join(' ')}`, true);
        }, timeout);

        child.stdout?.on('data', (data: string) => {
          stdoutLines.push(String(data));
        });

        child.stderr?.on('data', (data: string) => {
          stderrLines.push(String(data));
        });

        child.on('error', (err: any) => {
          if (err?.message) {
            spawnErrorMsg = String(err.message);
          }
          if (err && typeof err.exitCode !== 'number') {
            finish(err instanceof Error ? err.message : String(err), true);
          }
        });

        child.on('exit', (code: number) => {
          if (code === 0) {
            finish(stdoutLines.join('\n'), false);
          } else {
            finish(stderrLines.join('\n') || spawnErrorMsg || `Process exited with code ${code}`, true);
          }
        });
      }).catch((err) => {
        finish(err instanceof Error ? err.message : String(err), true);
      });
    });
  }

  static async getSystemStatus(): Promise<any> {
    const res = await this.exec(`sh /data/adb/modules/ZeroTierForKSU/zerotier.sh status`);
    try {
      const status = JSON.parse(res);
      if (this.debug) console.log("[KSU] Parsed Status:", status);

      // Handle empty object response
      if (Object.keys(status).length === 0) {
        console.warn("[KSU] Status returned empty object, returning default stopped state");
        return {
          enable: "",
          branch: "main",
          firewall: false,
          autoStart: false,
          apiToken: "",
          dns: "",
          uninstallKeep: false,
          routerRuleNew: 1,
          cliStatus: ""
        };
      }
      return status;
    } catch (e) {
      console.error("Failed to parse status JSON", e);
      return {};
    }
  }

  static async toggleAutoStart(enabled: boolean): Promise<void> {
    const cmd = enabled
      ? `rm ${this.ztPath}/MANUAL`
      : `touch ${this.ztPath}/MANUAL`;
    await this.exec(cmd);
  }

  static async toggleKeepData(enabled: boolean): Promise<void> {
    const cmd = enabled
      ? `touch ${this.ztPath}/KEEP_ON_UNINSTALL`
      : `rm ${this.ztPath}/KEEP_ON_UNINSTALL`;
    await this.exec(cmd);
  }

  static async toggleFirewall(enabled: boolean): Promise<void> {
    const action = enabled ? "A" : "D";
    await this.exec(`sh /data/adb/modules/ZeroTierForKSU/api.sh local firewall ${action}`);
  }

  static async switchChannel(channel: 'main' | 'dev'): Promise<void> {
    await this.exec(`sh /data/adb/modules/ZeroTierForKSU/zerotier.sh switch ${channel}`);
  }

  static async toggleCustomRouting(enabled: boolean): Promise<void> {
    const cmd = enabled
      ? `touch ${this.ztPath}/state/rule_new`
      : `rm ${this.ztPath}/state/rule_new`;
    await this.exec(cmd);
  }

  static async orbit(moonId: string): Promise<void> {
    await this.exec(`sh /data/adb/modules/ZeroTierForKSU/api.sh local moon orbit ${moonId}`);
  }

  static async unorbit(moonId: string): Promise<void> {
    await this.exec(`sh /data/adb/modules/ZeroTierForKSU/api.sh local moon deorbit ${moonId}`);
  }

  static async updateApiToken(token: string): Promise<void> {
    await this.exec(`sh /data/adb/modules/ZeroTierForKSU/api.sh apiToken update "${token}"`);
  }

  static async updateDns(dns: string): Promise<void> {
    await this.exec(`sh /data/adb/modules/ZeroTierForKSU/api.sh dns update "${dns.trim()}"`);
  }

  static async openUrl(url: string): Promise<void> {
    await this.exec(`am start -a android.intent.action.VIEW -d "${url}"`);
  }


}
