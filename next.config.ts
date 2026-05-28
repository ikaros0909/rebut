import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // IP / LAN 호스트에서 dev 서버에 접근할 때 cross-origin 차단을 풀어줌.
  // 미설정 시 RSC payload / HMR 자원이 차단되어 hydration 이 실패하고
  // 클라이언트 이벤트 핸들러 (onSubmit 등) 가 붙지 않음.
  // 형식: 호스트만 (protocol / port 제외). 와일드카드 가능.
  // 참고: https://nextjs.org/docs/app/api-reference/config/next-config-js/allowedDevOrigins
  allowedDevOrigins: [
    "10.2.2.30",
    "10.2.2.*",
    "localhost",
    "127.0.0.1",
    "*.ngrok-free.app",
    "*.ngrok.app",
    "*.ngrok.io",
    "*.ngrok-free.dev",
  ],
};

export default nextConfig;
