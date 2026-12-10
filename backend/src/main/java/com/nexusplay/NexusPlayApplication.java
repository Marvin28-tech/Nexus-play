package com.nexusplay;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class NexusPlayApplication {
    public static void main(String[] args) {
        SpringApplication.run(NexusPlayApplication.class, args);
    }
}
