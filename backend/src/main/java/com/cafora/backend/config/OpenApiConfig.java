package com.cafora.backend.config;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    public static final String BEARER_SCHEME = "supabaseJwt";

    @Bean
    public OpenAPI caforaOpenApi() {
        return new OpenAPI()
                .info(new Info()
                        .title("Vishyani Backend API")
                        .version("0.1.0")
                        .description("Multi-franchise, multi-cafe QR commerce SaaS REST API secured by Supabase Auth JWTs."))
                .addSecurityItem(new SecurityRequirement().addList(BEARER_SCHEME))
                .components(new Components().addSecuritySchemes(
                        BEARER_SCHEME,
                        new SecurityScheme()
                                .type(SecurityScheme.Type.HTTP)
                                .scheme("bearer")
                                .bearerFormat("JWT")
                                .description("Paste a valid Supabase Auth access token (JWT).")
                ));
    }
}
