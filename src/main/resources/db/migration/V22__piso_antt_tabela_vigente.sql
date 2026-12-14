-- Tabela A da ANTT vigente desde 30/09/2026 no lugar dos coeficientes de exemplo da V8.
-- Fonte: Portaria SUROC nº 22, de 28/09/2026 (DOU de 29/09/2026, edição extra), Anexo, Tabela A
-- (carga lotação, contratação da composição veicular ou do caminhão simples).
-- Diesel S10 de referência: R$ 7,33/L (média ANP de 20 a 26/09/2026).
-- Células vazias na portaria (configuração de eixos que não se usa para o tipo de carga) ficam sem
-- linha: para elas o sistema não calcula piso.

DELETE FROM coeficiente_piso_antt;

INSERT INTO coeficiente_piso_antt (tipo_carga, numero_eixos, ccd, cc, fonte, atualizado_em) VALUES
    ('GRANEL_SOLIDO', 2, 4.1056, 460.59, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('GRANEL_SOLIDO', 3, 5.2555, 552.24, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('GRANEL_SOLIDO', 4, 5.9476, 597.00, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('GRANEL_SOLIDO', 5, 6.8548, 664.83, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('GRANEL_SOLIDO', 6, 7.5641, 680.01, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('GRANEL_SOLIDO', 7, 8.2316, 820.34, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('GRANEL_SOLIDO', 9, 9.4318, 908.91, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),

    ('GRANEL_LIQUIDO', 2, 4.1796, 471.98, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('GRANEL_LIQUIDO', 3, 5.3511, 569.57, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('GRANEL_LIQUIDO', 4, 6.1019, 621.52, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('GRANEL_LIQUIDO', 5, 7.0226, 693.08, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('GRANEL_LIQUIDO', 6, 7.7372, 709.72, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('GRANEL_LIQUIDO', 7, 8.3700, 840.50, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('GRANEL_LIQUIDO', 9, 9.5909, 934.76, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),

    ('FRIGORIFICADA', 2, 4.8234, 520.07, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('FRIGORIFICADA', 3, 6.1659, 623.27, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('FRIGORIFICADA', 4, 7.0345, 686.63, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('FRIGORIFICADA', 5, 8.0623, 757.98, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('FRIGORIFICADA', 6, 8.8911, 772.35, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('FRIGORIFICADA', 7, 9.8134, 982.76, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('FRIGORIFICADA', 9, 11.1479, 1067.06, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),

    ('CONTEINERIZADA', 3, 5.2282, 544.75, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('CONTEINERIZADA', 4, 5.8755, 577.15, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('CONTEINERIZADA', 5, 6.7910, 647.29, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('CONTEINERIZADA', 6, 7.4986, 662.01, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('CONTEINERIZADA', 7, 8.2292, 819.69, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('CONTEINERIZADA', 9, 9.3486, 886.05, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),

    ('CARGA_GERAL', 2, 4.0738, 451.84, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('CARGA_GERAL', 3, 5.2177, 541.86, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('CARGA_GERAL', 4, 5.9180, 588.86, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('CARGA_GERAL', 5, 6.8284, 657.56, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('CARGA_GERAL', 6, 7.5347, 671.93, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('CARGA_GERAL', 7, 8.2727, 831.66, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('CARGA_GERAL', 9, 9.4114, 903.32, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),

    ('NEOGRANEL', 2, 3.6743, 451.84, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('NEOGRANEL', 3, 5.2162, 541.44, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('NEOGRANEL', 4, 5.9453, 596.35, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('NEOGRANEL', 5, 6.8284, 657.56, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('NEOGRANEL', 6, 7.5347, 671.93, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('NEOGRANEL', 7, 8.2727, 831.66, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('NEOGRANEL', 9, 9.4114, 903.32, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),

    ('PERIGOSA_GRANEL_SOLIDO', 2, 4.8756, 608.79, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('PERIGOSA_GRANEL_SOLIDO', 3, 6.0354, 703.16, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('PERIGOSA_GRANEL_SOLIDO', 4, 6.7644, 753.03, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('PERIGOSA_GRANEL_SOLIDO', 5, 7.6715, 820.86, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('PERIGOSA_GRANEL_SOLIDO', 6, 8.3808, 836.04, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('PERIGOSA_GRANEL_SOLIDO', 7, 9.0666, 981.39, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('PERIGOSA_GRANEL_SOLIDO', 9, 10.2747, 1072.15, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),

    ('PERIGOSA_GRANEL_LIQUIDO', 2, 4.9621, 632.58, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('PERIGOSA_GRANEL_LIQUIDO', 3, 6.1436, 732.90, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('PERIGOSA_GRANEL_LIQUIDO', 4, 6.8986, 789.96, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('PERIGOSA_GRANEL_LIQUIDO', 5, 7.8193, 861.51, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('PERIGOSA_GRANEL_LIQUIDO', 6, 8.5339, 878.16, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('PERIGOSA_GRANEL_LIQUIDO', 7, 9.1849, 1013.95, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('PERIGOSA_GRANEL_LIQUIDO', 9, 10.4138, 1110.41, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),

    ('PERIGOSA_FRIGORIFICADA', 2, 5.4315, 630.88, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('PERIGOSA_FRIGORIFICADA', 3, 6.7869, 737.63, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('PERIGOSA_FRIGORIFICADA', 4, 7.6718, 807.63, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('PERIGOSA_FRIGORIFICADA', 5, 8.6996, 878.98, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('PERIGOSA_FRIGORIFICADA', 6, 9.5284, 893.35, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('PERIGOSA_FRIGORIFICADA', 7, 10.4745, 1110.28, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('PERIGOSA_FRIGORIFICADA', 9, 11.8192, 1197.43, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),

    ('PERIGOSA_CONTEINERIZADA', 3, 5.6126, 645.45, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('PERIGOSA_CONTEINERIZADA', 4, 6.2966, 682.95, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('PERIGOSA_CONTEINERIZADA', 5, 7.2121, 753.10, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('PERIGOSA_CONTEINERIZADA', 6, 7.9198, 767.81, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('PERIGOSA_CONTEINERIZADA', 7, 8.6686, 930.51, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('PERIGOSA_CONTEINERIZADA', 9, 9.7960, 999.06, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),

    ('PERIGOSA_CARGA_GERAL', 2, 4.4482, 549.81, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('PERIGOSA_CARGA_GERAL', 3, 5.6021, 642.55, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('PERIGOSA_CARGA_GERAL', 4, 6.3392, 694.66, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('PERIGOSA_CARGA_GERAL', 5, 7.2495, 763.36, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('PERIGOSA_CARGA_GERAL', 6, 7.9558, 777.73, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('PERIGOSA_CARGA_GERAL', 7, 8.7121, 942.48, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('PERIGOSA_CARGA_GERAL', 9, 9.8588, 1016.33, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),

    ('GRANEL_PRESSURIZADA', 5, 7.1929, 757.81, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('GRANEL_PRESSURIZADA', 6, 7.9452, 784.82, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP),
    ('GRANEL_PRESSURIZADA', 9, 9.9531, 1052.26, 'Portaria SUROC nº 22/2026, Tabela A', CURRENT_TIMESTAMP);

-- Qual norma está carregada e com que diesel ela foi calculada. Uma linha só (id = 1).
-- A Lei 13.703/2018 manda a ANTT publicar a tabela até 20/01 e 20/07 e republicar quando o diesel
-- varia 5% ou mais; o job de revisão compara esta linha com o calendário e com o último diesel
-- informado e avisa quando a tabela pode estar vencida.
CREATE TABLE norma_piso_antt (
    id                  INTEGER        NOT NULL PRIMARY KEY CHECK (id = 1),
    norma               VARCHAR(200)   NOT NULL,
    vigente_desde       DATE           NOT NULL,
    diesel_referencia   NUMERIC(6, 2)  NOT NULL CHECK (diesel_referencia > 0),
    -- Último preço médio do diesel S10 (ANP) informado pelo administrador, para o gatilho de 5%.
    diesel_observado    NUMERIC(6, 2)  CHECK (diesel_observado > 0),
    diesel_observado_em DATE,
    atualizado_em       TIMESTAMP WITH TIME ZONE NOT NULL
);

INSERT INTO norma_piso_antt (id, norma, vigente_desde, diesel_referencia, atualizado_em)
VALUES (1, 'Portaria SUROC nº 22/2026, Tabela A', DATE '2026-09-30', 7.33, CURRENT_TIMESTAMP);
