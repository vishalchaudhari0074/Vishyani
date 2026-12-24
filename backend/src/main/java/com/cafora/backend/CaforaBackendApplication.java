package com.cafora.backend;

import com.cafora.backend.config.CaforaProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;

@SpringBootApplication
@EnableConfigurationProperties(CaforaProperties.class)
public class CaforaBackendApplication {

    public static void main(String[] args) {
        SpringApplication.run(CaforaBackendApplication.class, args);
    }
}
