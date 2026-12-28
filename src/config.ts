export const config = {
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: process.env.DATABASE_URL ?? 'postgres://catraca:catraca@localhost:5432/catraca',
  partnerApiKey: process.env.PARTNER_API_KEY || 'catraca-parceiro-dev',
  /** Multiplica os atrasos do gateway simulado. Só os testes usam valor diferente de 1. */
  gatewayTimeScale: Number(process.env.GATEWAY_TIME_SCALE ?? 1),
};
