# Build em duas etapas: compila com Maven e roda só com o JRE.
FROM maven:3.9.16-eclipse-temurin-21 AS build
WORKDIR /app
# Dependências primeiro: a camada fica em cache enquanto o pom.xml não muda.
COPY pom.xml .
RUN mvn -q -B dependency:go-offline
COPY src ./src
RUN mvn -q -B package -DskipTests

FROM eclipse-temurin:21.0.12.1_1-jre-alpine
WORKDIR /app
# Sem root dentro do contêiner.
RUN addgroup -S fretai && adduser -S fretai -G fretai
# O volume dos documentos nasce com o dono desta pasta; sem ela, seria do root e nenhum envio gravaria.
RUN mkdir -p /dados/arquivos && chown -R fretai:fretai /dados
USER fretai
COPY --from=build /app/target/fretai-*.jar app.jar
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
